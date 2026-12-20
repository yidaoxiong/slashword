import { useState } from 'react'
import { useAppStore } from '../store/useAppStore'
import { nextMilestone } from '../core/reward'
import { HistoryPanel } from '../components/HistoryPanel'

export function DonePage() {
  const { checkin, streak, reward, queue, addMore, practiceCard } = useAppStore()
  const [adding, setAdding] = useState(false)
  const [msg, setMsg] = useState('')
  const [showHistory, setShowHistory] = useState(false)

  /**
   * 用时。
   *
   * 原来是 `Math.max(1, ...)`，写死兜底成 1 分钟 —— 结果 durationSec 算错了
   * 也照样显示"约 1 分钟"，问题被藏了好几个月。这里改成不到一分钟就报秒，
   * 数字不对一眼能看出来。
   */
  const sec = Math.max(0, Math.round(checkin?.durationSec ?? 0))
  const timeLabel =
    sec <= 0 ? '—' : sec < 60 ? `${sec} 秒` : `约 ${Math.round(sec / 60)} 分钟`

  const add = async (n: number, kind: 'new' | 'weak' = 'new') => {
    setAdding(true)
    setMsg('')
    const r = await addMore(n, kind)
    // 加了几个不会体现在这里（马上跳去学习了），只有加不上的时候才需要说话
    if (r.added === 0) setMsg(r.reason ?? '没能加上，稍后再试')
    setAdding(false)
  }

  return (
    <div className="mx-auto flex min-h-full w-full max-w-md flex-col sm:max-w-lg items-center px-5 py-16">
      <div className="pop flex h-20 w-20 items-center justify-center rounded-full bg-ok-soft">
        <div className="text-[34px] text-ok">✓</div>
      </div>

      <div className="mt-5 text-[22px] font-medium text-neutral-900">打卡成功</div>
      <div className="mt-1 text-[13px] text-neutral-500">
        今天全部训练环节都完成了
      </div>

      <div className="mt-8 w-full rounded-card bg-white p-5 shadow-sm ring-1 ring-black/5">
        <Row label="连续打卡" value={`${streak + 1} 天`} highlight />
        <Row label="今日新学" value={`${queue.filter((q) => q.isNew).length} 个`} />
        <Row label="今日复习" value={`${queue.filter((q) => !q.isNew).length} 个`} />
        <Row label="用时" value={timeLabel} />
        <div className="flex items-center justify-between border-t border-neutral-100 pt-3">
          <span className="text-[13px] text-neutral-500">今日奖金</span>
          <span className="flex items-baseline gap-1.5">
            {reward.today > 0 ? (
              <>
                <span className="pop text-[20px] font-semibold text-[#ff8f1f]">
                  +¥{reward.today}
                </span>
                <span className="text-[12px] text-neutral-400">
                  累计 ¥{reward.total}
                </span>
              </>
            ) : (
              <span className="text-[13px] text-neutral-400">
                再 {nextMilestone(reward.day).daysLeft} 天可得 ¥
                {nextMilestone(reward.day).amount}
              </span>
            )}
          </span>
        </div>
      </div>

      <div className="mt-6 w-full">
        <div className="text-center text-[12px] text-neutral-400">还想再加练？</div>
        <div className="mt-2 flex gap-2">
          {[5, 10, 20].map((n) => (
            <button
              key={n}
              type="button"
              disabled={adding}
              onClick={() => void add(n, 'new')}
              className="h-11 flex-1 rounded-xl bg-white text-[14px] text-neutral-700 shadow-sm ring-1 ring-black/5 active:bg-neutral-50 disabled:opacity-50"
            >
              +{n} 新词
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={adding}
          onClick={() => void add(10, 'weak')}
          className="mt-2 h-11 w-full rounded-xl bg-brand-50 text-[14px] text-brand-600 ring-1 ring-brand-200 active:bg-brand-100 disabled:opacity-50"
        >
          专攻薄弱词（10 个）
        </button>
        {msg && (
          <div className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-center text-[12px] text-[#854f0b]">
            {msg}
          </div>
        )}
      </div>

      <div className="mt-6 text-center text-[12px] leading-relaxed text-neutral-400">
        明天同一时间再来
        <br />
        连续天数断了就从头数，别断
      </div>

      {/* 历史入口。放在这里是因为"打卡历史"挂在学习页上，
          而孩子刚打完卡就离开学习页了 —— 只挂在学习页的话，
          刚学完反而看不到自己的记录 */}
      <button
        type="button"
        onClick={() => setShowHistory(true)}
        className="mt-4 text-[12px] text-neutral-400 underline underline-offset-4 active:text-neutral-600"
      >
        看看打卡历史
      </button>

      {showHistory && (
        <HistoryPanel
          onClose={() => setShowHistory(false)}
          onPractice={async (cardId) => {
            const r = await practiceCard(cardId)
            if (r.ok) {
              // 重新进入学习了，这个页面马上会被换掉，不用提示
              setShowHistory(false)
            }
            return r
          }}
        />
      )}
    </div>
  )
}

function Row({
  label,
  value,
  highlight,
}: {
  label: string
  value: string
  highlight?: boolean
}) {
  return (
    <div className="flex items-center justify-between border-b border-neutral-100 py-3 last:border-0">
      <span className="text-[13px] text-neutral-500">{label}</span>
      <span
        className={`text-[15px] ${highlight ? 'font-medium text-brand-500' : 'text-neutral-800'}`}
      >
        {value}
      </span>
    </div>
  )
}
