import { useEffect, useState } from 'react'
import { buildHistory, type HistoryDay, type HistoryWord } from '../core/history'
import { BADGE_TEXT, type MemoryBadge } from '../core/memory'
import { getRepo } from '../storage'
import { useAppStore } from '../store/useAppStore'
import { getUserId } from '../store/useAuthStore'

/**
 * 打卡历史：按天倒序，每天的词 + 记忆程度，点词能重新打卡。
 *
 * 记忆程度 = 掌握度均值 + FSRS 到期惩罚（见 core/memory.ts）。
 * 「要复习」的行整行淡红底，一眼挑得出来。
 */

const BADGE_STYLE: Record<
  MemoryBadge,
  { bg: string; fg: string; bar: string }
> = {
  solid: { bg: 'bg-ok-soft', fg: 'text-[#0f6e56]', bar: '#1d9e75' },
  fair: { bg: 'bg-warn-soft', fg: 'text-[#854f0b]', bar: '#c47f17' },
  weak: { bg: 'bg-bad-soft', fg: 'text-[#a32d2d]', bar: '#e24b4a' },
}

function fmtTime(ts: number): string {
  const d = new Date(ts)
  return `${d.getMonth() + 1}-${d.getDate()} ${String(d.getHours()).padStart(
    2,
    '0',
  )}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function HistoryPanel({
  onClose,
  onPractice,
}: {
  onClose: () => void
  onPractice: (cardId: string) => Promise<{ ok: boolean; reason?: string }>
}) {
  const { config, catalog } = useAppStore()
  const [days, setDays] = useState<HistoryDay[] | null>(null)
  const [picked, setPicked] = useState<HistoryWord | null>(null)
  /** 二次确认：点了"重新打卡"先问一遍，别一不小心就排进队列 */
  const [confirming, setConfirming] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  // 只看当前这本词书的历史。开着五上时看到厚海的词混在里面，
  // 两本教材的进度就分不清了
  const bookId = config?.activeBook
  const bookName =
    catalog.find((b) => b.id === bookId)?.name ?? '当前词书'

  useEffect(() => {
    let alive = true
    setDays(null)
    void buildHistory(getRepo(), getUserId(), Date.now(), bookId).then((d) => {
      if (alive) setDays(d)
    })
    return () => {
      alive = false
    }
  }, [bookId])

  const doPractice = async () => {
    if (!picked) return
    setBusy(true)
    const r = await onPractice(picked.cardId)
    setBusy(false)
    if (r.ok) {
      setPicked(null)
      setConfirming(false)
      onClose()
    } else {
      setMsg(r.reason ?? '排不进今天的队列')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-neutral-50">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col overflow-hidden short:py-2">
        <div className="flex items-center justify-between bg-white px-4 py-3 shadow-sm">
          <div>
            <div className="text-[15px] font-medium text-neutral-900">
              打卡历史
            </div>
            <div className="text-[11px] text-neutral-400">
              {bookName} · 点一个词可以重新打卡
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-[13px] text-neutral-400 active:bg-neutral-50"
          >
            收起
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-6 pt-3">
          {days === null && (
            <div className="py-10 text-center text-[13px] text-neutral-400">
              正在读…
            </div>
          )}
          {days !== null && days.length === 0 && (
            <div className="py-10 text-center text-[13px] text-neutral-400">
              还没有打卡记录
            </div>
          )}

          {days?.map((day) => (
            <div key={day.key} className="mb-5">
              <div className="flex items-baseline gap-2 pb-1.5">
                <span className="text-[13px] font-medium text-neutral-700">
                  {day.label}
                </span>
                <span className="text-[11px] text-neutral-400">
                  {day.words.length} 个词
                  {day.minutes > 0 && ` · ${day.minutes} 分钟`}
                </span>
              </div>

              <div className="overflow-hidden rounded-card bg-white shadow-sm ring-1 ring-black/5">
                {day.words.map((w, i) => {
                  const st = BADGE_STYLE[w.badge]
                  return (
                    <button
                      key={w.cardId}
                      type="button"
                      onClick={() => {
                        setPicked(w)
                        setConfirming(false)
                        setMsg('')
                      }}
                      className={`flex w-full items-center gap-2 px-3 py-2.5 text-left ${
                        i > 0 ? 'border-t border-neutral-100' : ''
                      } ${w.badge === 'weak' ? 'bg-bad-soft/50' : ''} active:bg-neutral-50`}
                    >
                      <span className="w-[42%] shrink-0 truncate text-[14px] font-medium text-neutral-800">
                        {w.word}
                      </span>
                      <span className="w-[24%] shrink-0 truncate text-[12px] text-neutral-400">
                        {w.cn}
                      </span>
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-200">
                        <span
                          className="block h-full rounded-full"
                          style={{
                            width: `${w.score}%`,
                            background: st.bar,
                          }}
                        />
                      </span>
                      <span
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] ${st.bg} ${st.fg}`}
                      >
                        {BADGE_TEXT[w.badge]}
                      </span>
                      <span className="shrink-0 text-[13px] text-neutral-300">›</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 详情抽屉 */}
      {picked && (
        <div className="fixed inset-0 z-50">
          <div
            className="absolute inset-0 bg-black/35"
            onClick={() => {
              setPicked(null)
              setConfirming(false)
            }}
          />
          <div className="absolute inset-x-0 bottom-0 mx-auto max-w-md rounded-t-2xl bg-white px-5 pb-7 pt-3 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-neutral-200" />

            <div className="text-[20px] font-medium text-neutral-900">
              {picked.word}
            </div>
            <div className="text-[12px] text-neutral-400">
              {picked.cn}
              {picked.cn && ' · '}
              {fmtTime(picked.lastAt)}
            </div>

            <div className="mt-4 flex gap-2">
              <div className="flex-1 rounded-lg bg-neutral-50 p-2.5 text-center">
                <div
                  className="text-[17px] font-semibold"
                  style={{ color: BADGE_STYLE[picked.badge].bar }}
                >
                  {picked.score}
                </div>
                <div className="text-[10px] text-neutral-400">记忆程度</div>
              </div>
              <div className="flex-1 rounded-lg bg-neutral-50 p-2.5 text-center">
                <div className="text-[17px] font-semibold text-neutral-700">
                  {picked.attempts}
                </div>
                <div className="text-[10px] text-neutral-400">复习次数</div>
              </div>
              <div className="flex-1 rounded-lg bg-neutral-50 p-2.5 text-center">
                <div className="text-[17px] font-semibold text-neutral-700">
                  {picked.days}
                </div>
                <div className="text-[10px] text-neutral-400">出现过天数</div>
              </div>
            </div>

            <div className="mt-3 text-[12px] text-neutral-500">
              最近一次：
              <span
                className={
                  picked.lastCorrect ? 'text-[#0f6e56]' : 'text-[#a32d2d]'
                }
              >
                {picked.lastCorrect ? '答对了' : '答错了'}
              </span>
              {picked.overdueDays > 0 && (
                <span className="ml-2 text-[#a32d2d]">
                  已超期 {picked.overdueDays} 天，该复习了
                </span>
              )}
            </div>

            {msg && (
              <div className="mt-2 rounded-lg bg-bad-soft px-3 py-2 text-[12px] text-[#a32d2d]">
                {msg}
              </div>
            )}

            {!confirming ? (
              <button
                type="button"
                disabled={!picked.available}
                onClick={() => setConfirming(true)}
                className="mt-4 h-11 w-full rounded-xl bg-brand-500 text-[14px] text-white active:bg-brand-600 disabled:bg-neutral-200 disabled:text-neutral-400"
              >
                {picked.available
                  ? '重新打卡这个词'
                  : '这个词已不在词表里'}
              </button>
            ) : (
              <div className="mt-4">
                <div className="rounded-xl bg-neutral-50 px-3 py-2.5 text-[13px] text-neutral-600">
                  确定要重新打卡「{picked.word}」吗？会排在当前这道题之后。
                </div>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirming(false)
                      setMsg('')
                    }}
                    className="h-11 flex-1 rounded-xl bg-white text-[14px] text-neutral-600 shadow-sm ring-1 ring-black/5 active:bg-neutral-50"
                  >
                    算了
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void doPractice()}
                    className="h-11 flex-1 rounded-xl bg-brand-500 text-[14px] text-white active:bg-brand-600 disabled:opacity-40"
                  >
                    {busy ? '排入中…' : '确定'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
