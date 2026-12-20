import type { Repository } from '../storage/repository'
import type { Card, Skill, WordEntry } from '../types'
import { resolveEntry, todayKey } from './queue'
import { type MemoryBadge, memoryState } from './memory'

/**
 * 打卡历史：把复习事件流还原成"每天学了哪些词"。
 *
 * 为什么不直接读打卡记录（CheckinRecord）？
 * 它只存了 newCount / reviewCount —— 几个词，没存是哪些词。
 * 但复习日志（ReviewLog）里有 cardId 和 reviewedAt，
 * 按天分组去重就能还原当天的词表，数据库一行都不用改。
 */

export interface HistoryWord {
  cardId: string
  /** 词条 id —— 重打时要用；词被删掉了就是 null */
  entryId: string | null
  word: string
  cn: string
  /** 记忆程度 0–100（已叠加到期惩罚） */
  score: number
  /** 纯掌握度均值 */
  base: number
  badge: MemoryBadge
  /** 超期天数 */
  overdueDays: number
  /** 这个词一共练过几次（环节级） */
  attempts: number
  /** 出现在几天里 */
  days: number
  /** 最近一次的结果 */
  lastCorrect: boolean | null
  lastAt: number
  /** 还能不能重新打卡（词还在不在词表里） */
  available: boolean
}

export interface HistoryDay {
  /** 2026-12-20 */
  key: string
  /** 12-20 周日 */
  label: string
  /** 当天的词 */
  words: HistoryWord[]
  /** 当天用了多少分钟（从打卡记录里取） */
  minutes: number
}

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function dayLabel(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  if (!y || !m || !d) return key
  const dt = new Date(y, m - 1, d)
  return `${m}-${String(d).padStart(2, '0')} ${WEEK[dt.getDay()]}`
}

/** 每个词当天最后一次练的是哪个环节（决定"当天练了什么"） */
interface DayWord {
  cardId: string
  skills: Set<Skill>
  lastAt: number
  lastCorrect: boolean
  count: number
}

export async function buildHistory(
  repo: Repository,
  userId: string,
  now: number,
  /** 只看这一本词书的记录。不传＝全部 */
  book?: string,
): Promise<HistoryDay[]> {
  const [allLogs, allCards, checkins] = await Promise.all([
    repo.listLogs(userId),
    repo.listCards(userId),
    repo.listCheckins(userId),
  ])
  if (allLogs.length === 0) return []

  /**
   * 按词书过滤。
   *
   * 一本词书一份历史：家长打开「五年级上」时看到的不该是厚海的词混在里面 ——
   * 两本教材的进度本来就要分开看。
   */
  const cards = book
    ? allCards.filter((c) => c.book === book)
    : allCards
  const cardIds = new Set(cards.map((c) => c.id))
  const logs = book
    ? allLogs.filter((l) => cardIds.has(l.cardId))
    : allLogs
  if (logs.length === 0) return []

  const cardById = new Map<string, Card>(cards.map((c) => [c.id, c]))

  // 1) 按天分组
  const dayMap = new Map<string, Map<string, DayWord>>()
  for (const log of logs) {
    const key = todayKey(log.reviewedAt)
    let words = dayMap.get(key)
    if (!words) {
      words = new Map()
      dayMap.set(key, words)
    }
    const w = words.get(log.cardId)
    if (!w) {
      words.set(log.cardId, {
        cardId: log.cardId,
        skills: new Set([log.skill]),
        lastAt: log.reviewedAt,
        lastCorrect: log.correct,
        count: 1,
      })
    } else {
      w.skills.add(log.skill)
      w.count += 1
      if (log.reviewedAt >= w.lastAt) {
        w.lastAt = log.reviewedAt
        w.lastCorrect = log.correct
      }
    }
  }

  // 2) 每个词在所有天里的汇总（累计次数、练过哪些环节）
  const total = new Map<
    string,
    { skills: Set<Skill>; count: number; days: number; lastAt: number; lastCorrect: boolean }
  >()
  for (const [, words] of dayMap) {
    for (const [cardId, w] of words) {
      const t = total.get(cardId)
      if (!t) {
        total.set(cardId, {
          skills: new Set(w.skills),
          count: w.count,
          days: 1,
          lastAt: w.lastAt,
          lastCorrect: w.lastCorrect,
        })
      } else {
        for (const s of w.skills) t.skills.add(s)
        t.count += w.count
        t.days += 1
        if (w.lastAt >= t.lastAt) {
          t.lastAt = w.lastAt
          t.lastCorrect = w.lastCorrect
        }
      }
    }
  }

  // 3) 词条：卡片里存的 entryIds[0] 是位置编号，词表一清洗就指向别的词，
  //    拿不到就按词表的 wordKey 反查
  const entriesByBook = new Map<string, WordEntry[]>()
  const entryCache = new Map<string, WordEntry | null>()
  async function findEntry(card: Card): Promise<WordEntry | null> {
    const first = card.entryIds[0]
    if (first) {
      const hit = entryCache.get(first)
      if (hit !== undefined) return hit
      const e = await repo.getEntry(first)
      entryCache.set(first, e ?? null)
      if (e) return e
    }
    let list = entriesByBook.get(card.book)
    if (!list) {
      list = await repo.listEntries(card.book)
      entriesByBook.set(card.book, list)
    }
    return resolveEntry(list, card) ?? null
  }

  const minutesByDay = new Map<string, number>()
  for (const c of checkins) {
    minutesByDay.set(c.date, Math.max(0, Math.round((c.durationSec ?? 0) / 60)))
  }

  // 4) 组装
  const days: HistoryDay[] = []
  for (const [key, words] of dayMap) {
    const list: HistoryWord[] = []
    for (const [cardId, w] of words) {
      const card = cardById.get(cardId)
      if (!card) continue
      const entry = await findEntry(card)
      const agg = total.get(cardId)
      const skills = agg ? [...agg.skills] : []
      const mem = memoryState(card, now, skills)
      list.push({
        cardId,
        entryId: entry?.id ?? null,
        word: card.display,
        cn: entry?.cn ?? '',
        score: mem.score,
        base: mem.base,
        badge: mem.badge,
        overdueDays: mem.overdueDays,
        attempts: agg?.count ?? w.count,
        days: agg?.days ?? 1,
        lastCorrect: agg ? agg.lastCorrect : w.lastCorrect,
        lastAt: agg?.lastAt ?? w.lastAt,
        available: !!entry,
      })
    }
    // 当天先学的排前面
    list.sort((a, b) => a.lastAt - b.lastAt)
    days.push({
      key,
      label: dayLabel(key),
      words: list,
      minutes: minutesByDay.get(key) ?? 0,
    })
  }

  days.sort((a, b) => (a.key < b.key ? 1 : -1))
  return days
}
