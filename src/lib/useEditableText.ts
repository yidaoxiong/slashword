import { useCallback, useState } from 'react'

/**
 * 带光标的文本输入状态。
 *
 * 原来输错一个字母只能一直删到那个位置 —— 只能从末尾删。
 * 拼写关一个词 8 个字母，第 2 个敲错，得删掉后面 6 个再重打，
 * 孩子很可能干脆整词重来。
 *
 * 这里把 value 和 cursor 放在**同一个 state 里**更新 ——
 * 分成两个 useState 会出现"字符插进去了、光标还是旧位置"的中间态。
 */
export interface EditableText {
  value: string
  /** 光标位置：0 在第一个字符前，value.length 在末尾 */
  cursor: number
  /** 在光标处插入 */
  type: (ch: string) => void
  /** 删光标前一个字符 */
  backspace: () => void
  /** 删光标后一个字符（Delete 键） */
  del: () => void
  left: () => void
  right: () => void
  home: () => void
  end: () => void
  /** 点一下文字，把光标挪到那个位置 */
  moveTo: (index: number) => void
  reset: (text?: string) => void
}

export function useEditableText(maxLen: number): EditableText {
  const [ed, setEd] = useState({ value: '', cursor: 0 })

  const type = useCallback(
    (ch: string) => {
      setEd((s) => {
        if (s.value.length + ch.length > maxLen) return s
        const v = s.value.slice(0, s.cursor) + ch + s.value.slice(s.cursor)
        return { value: v, cursor: s.cursor + ch.length }
      })
    },
    [maxLen],
  )

  const backspace = useCallback(() => {
    setEd((s) => {
      if (s.cursor === 0) return s
      return {
        value: s.value.slice(0, s.cursor - 1) + s.value.slice(s.cursor),
        cursor: s.cursor - 1,
      }
    })
  }, [])

  const del = useCallback(() => {
    setEd((s) => {
      if (s.cursor >= s.value.length) return s
      return {
        value: s.value.slice(0, s.cursor) + s.value.slice(s.cursor + 1),
        cursor: s.cursor,
      }
    })
  }, [])

  // 移动光标不改文字
  const left = useCallback(
    () => setEd((s) => (s.cursor > 0 ? { ...s, cursor: s.cursor - 1 } : s)),
    [],
  )
  const right = useCallback(
    () =>
      setEd((s) =>
        s.cursor < s.value.length ? { ...s, cursor: s.cursor + 1 } : s,
      ),
    [],
  )
  const home = useCallback(() => setEd((s) => ({ ...s, cursor: 0 })), [])
  const end = useCallback(
    () => setEd((s) => ({ ...s, cursor: s.value.length })),
    [],
  )

  const moveTo = useCallback(
    (i: number) =>
      setEd((s) => ({
        ...s,
        cursor: Math.max(0, Math.min(s.value.length, i)),
      })),
    [],
  )

  const reset = useCallback(
    (text = '') => setEd({ value: text, cursor: text.length }),
    [],
  )

  return {
    value: ed.value,
    cursor: ed.cursor,
    type,
    backspace,
    del,
    left,
    right,
    home,
    end,
    moveTo,
    reset,
  }
}
