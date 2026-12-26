import { useEffect } from 'react'

/**
 * 物理键盘输入。
 * 笔记本自带键盘、PC 键盘、iPad 外接键盘走的是同一个 keydown 事件，
 * 所以不用区分设备，统一监听即可。屏幕上的虚拟键盘仍然保留（触屏时用）。
 *
 * 方向键 / Delete / Home / End 是可选的回调 —— 没有光标位置的旧调用点
 * （比如只有选择题的地方）不传就不响应。
 */
export function useTyping(params: {
  enabled: boolean
  onChar: (ch: string) => void
  onBackspace: () => void
  onSubmit: () => void
  onLeft?: () => void
  onRight?: () => void
  onDelete?: () => void
  onHome?: () => void
  onEnd?: () => void
}) {
  const {
    enabled,
    onChar,
    onBackspace,
    onSubmit,
    onLeft,
    onRight,
    onDelete,
    onHome,
    onEnd,
  } = params

  useEffect(() => {
    if (!enabled) return

    const handler = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return

      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return
      }

      if (e.key === 'Backspace') {
        e.preventDefault()
        onBackspace()
        return
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        onSubmit()
        return
      }
      if (e.key === 'Escape') {
        return
      }

      // ---- 改错用：光标移动 / 删一个字 ----
      // preventDefault 是必须的：方向键默认会滚页面，
      // 孩子按一下左键，页面跟着跳一下，很干扰
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        onLeft?.()
        return
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        onRight?.()
        return
      }
      if (e.key === 'Delete') {
        e.preventDefault()
        onDelete?.()
        return
      }
      if (e.key === 'Home') {
        e.preventDefault()
        onHome?.()
        return
      }
      if (e.key === 'End') {
        e.preventDefault()
        onEnd?.()
        return
      }

      // 单词可能出现的字符：任意语言的字母、空格、连字符、撇号，外加西语的 ¿ ¡。
      // 不能写成 [a-zA-Z] —— 那样会把西语的 ñ 和 á é í ó ú ü 全部静默丢掉，
      // 键盘敲了没反应，孩子只会以为是自己按错了。
      if (e.key.length === 1 && /^[\p{L} '\-¿¡]$/u.test(e.key)) {
        e.preventDefault()
        // 不能 toLowerCase()：英语词书要校核大小写，这里转小写的话
        // 物理键盘永远敲不出 India / PE，严格校核就成了死局。
        // 宽松模式本来就走 normalize() 归一，原样传也没影响
        onChar(e.key)
      }
    }

    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [
    enabled,
    onChar,
    onBackspace,
    onSubmit,
    onLeft,
    onRight,
    onDelete,
    onHome,
    onEnd,
  ])
}
