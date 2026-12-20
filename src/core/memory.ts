import type { Card, Skill } from '../types'

/**
 * 记忆程度：掌握度均值 + FSRS 到期状态。
 *
 * 只看掌握度会骗人：一个词掌握度 85（其实挺牢），但已经超期 3 天，
 * 那它现在就该复习 —— 孩子考前突击背下来的，不复习三天就忘。
 * 所以超期要扣分，而且超得越久扣得越多。
 *
 * 扣分公式：超期当天起扣 10 分，之后每天多扣 3 分，最多扣 35 分。
 * 35 是上限：一个词超期两个月和超期十天，遗忘程度差不多，
 * 再往下扣只会让所有老词都变成"要复习"，那一栏就失去意义了。
 */

export type MemoryBadge = 'solid' | 'fair' | 'weak'

export interface MemoryState {
  /** 记忆程度 0–100（已叠加到期惩罚），进度条用它 */
  score: number
  /** 纯掌握度均值（不含到期惩罚），详情里单独显示 */
  base: number
  badge: MemoryBadge
  /** 超期天数，没超期是 0 */
  overdueDays: number
  /** 实际练过的环节数 */
  practiced: number
  /** 下次复习时间戳 */
  due: number
}

const DAY = 86_400_000
const MAX_PENALTY = 35

/** 徽章三档的分数线 */
export const BADGE_CUT = { solid: 80, fair: 55 }

export function memoryBadge(score: number): MemoryBadge {
  if (score >= BADGE_CUT.solid) return 'solid'
  if (score >= BADGE_CUT.fair) return 'fair'
  return 'weak'
}

/**
 * @param skills 这个词**实际练过**的环节。
 *   不能用"当前启用的环节"—— 那里面会有从没练过的维度（值为 0），
 *   混进均值会把老词（当年只练了两关）算成"不牢"，白冤枉孩子。
 */
export function memoryState(
  card: Card,
  now: number,
  skills: Skill[],
): MemoryState {
  const practiced = skills.filter((s) => card.mastery[s] !== undefined)
  const base = practiced.length
    ? practiced.reduce((a, s) => a + (card.mastery[s] ?? 0), 0) / practiced.length
    : 0

  const overdueDays =
    card.due > 0 && card.due < now ? Math.floor((now - card.due) / DAY) : 0
  const penalty =
    overdueDays > 0 ? Math.min(MAX_PENALTY, 10 + overdueDays * 3) : 0

  const score = Math.max(0, Math.min(100, Math.round(base - penalty)))

  return {
    score,
    base: Math.round(base),
    badge: memoryBadge(score),
    overdueDays,
    practiced: practiced.length,
    due: card.due,
  }
}

/** 徽章的中文名 */
export const BADGE_TEXT: Record<MemoryBadge, string> = {
  solid: '牢',
  fair: '一般',
  weak: '要复习',
}
