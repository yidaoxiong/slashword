import { useEffect, useState } from 'react'
import { EXTRA_KEYS } from '../core/lang'
import type { Lang } from '../types'

interface Props {
  onKey: (ch: string) => void
  onBackspace: () => void
  onSubmit: () => void
  disabled?: boolean
  /** 桌面端默认收起：有物理键盘时屏幕键盘纯占地方 */
  visible?: boolean
  /** 词库语言，决定要不要多一行特殊字符（西语的 ñ 和重音） */
  lang?: Lang
  /** 要不要给大写切换键。英语词书有 India / PE / Mid-Autumn 这类词 */
  allowCase?: boolean
  /** 换词/换环节时把大写状态清掉，免得上一题的 ⇧ 带到下一题 */
  resetKey?: string
}

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']

export function LetterKeyboard({
  onKey,
  onBackspace,
  onSubmit,
  disabled,
  visible = true,
  lang = 'en',
  allowCase = false,
  resetKey,
}: Props) {
  const extra = EXTRA_KEYS[lang] ?? []
  const [caps, setCaps] = useState(false)

  useEffect(() => setCaps(false), [resetKey])

  /** 大写状态下把字母键整体抬成大写，孩子看得见当前状态 */
  const keyChar = (ch: string) => (caps ? ch.toUpperCase() : ch)

  if (!visible) {
    return (
      <div className="mt-5 rounded-xl bg-neutral-50 px-4 py-3">
        <div className="text-center text-[12px] text-neutral-400">
          直接用键盘拼写，回车提交
        </div>
        {/* 收起也保留特殊字符键：Mac 上打 ñ 要 Option+N 再按 n，
            孩子根本记不住，只能靠点。字母用物理键盘敲，特殊字符用点的最省事 */}
        {extra.length > 0 && (
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            {extra.map((ch) => (
              <button
                key={ch}
                type="button"
                disabled={disabled}
                onClick={() => onKey(ch)}
                className="h-10 w-10 rounded-lg bg-white text-[15px] font-medium text-neutral-800 shadow-sm ring-1 ring-black/8 active:bg-brand-50 disabled:opacity-40"
              >
                {ch}
              </button>
            ))}
          </div>
        )}
      </div>
    )
  }
  return (
    <div className="w-full select-none">
      {/* 西语特殊字符单独一行，且用 flex-1 均分 ——
          原来固定 w-10 会在窄屏折成两行，把卡片挤没了 */}
      {extra.length > 0 && (
        <div className="kb-row flex justify-center">
          {extra.map((ch) => (
            <button
              key={ch}
              type="button"
              disabled={disabled}
              onClick={() => onKey(ch)}
              className="kb-key-sm relative flex-1 rounded-lg bg-neutral-100 font-medium text-neutral-800 shadow-sm ring-1 ring-black/8 active:bg-brand-50 disabled:opacity-40"
            >
              {ch}
            </button>
          ))}
        </div>
      )}

      {ROWS.map((row, ri) => (
        <div key={ri} className="kb-row flex justify-center">
          {row.split('').map((ch) => (
            <button
              key={ch}
              type="button"
              disabled={disabled}
              onClick={() => onKey(keyChar(ch))}
              className="kb-key relative flex-1 rounded-lg bg-white font-medium text-neutral-800 shadow-sm ring-1 ring-black/8 active:bg-brand-50 disabled:opacity-40"
            >
              {keyChar(ch)}
            </button>
          ))}
        </div>
      ))}

      {/* 空格 / 连字符 / 大写 / 退格 / 确定 挤在一行：手机上每一行都是钱 */}
      <div className="kb-row flex justify-center">
        {allowCase && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => setCaps((v) => !v)}
            className={`kb-key relative w-10 shrink-0 rounded-lg text-[15px] font-medium shadow-sm ring-1 active:bg-neutral-100 disabled:opacity-40 ${
              caps
                ? 'bg-brand-500 text-white ring-brand-500'
                : 'bg-white text-neutral-600 ring-black/8'
            }`}
          >
            ⇧
          </button>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={() => onKey(' ')}
          className="kb-key relative flex-[2] rounded-lg bg-white text-[12px] text-neutral-600 shadow-sm ring-1 ring-black/8 active:bg-neutral-100 disabled:opacity-40"
        >
          空格
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onKey('-')}
          className="kb-key relative flex-1 rounded-lg bg-white text-[12px] text-neutral-600 shadow-sm ring-1 ring-black/8 active:bg-neutral-100 disabled:opacity-40"
        >
          连字符
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={onBackspace}
          className="kb-key relative w-10 shrink-0 rounded-lg bg-white text-[13px] font-medium text-neutral-600 shadow-sm ring-1 ring-black/8 active:bg-neutral-100 disabled:opacity-40"
        >
          ⌫
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={onSubmit}
          className="kb-key relative w-14 shrink-0 rounded-lg bg-brand-500 text-[13px] font-medium text-white shadow-sm active:bg-brand-600 disabled:opacity-40"
        >
          确定
        </button>
      </div>
    </div>
  )
}
