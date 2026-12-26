import { Fragment } from 'react'

/**
 * 把输入的文字渲染出来，并在光标位置插一条竖线。
 *
 * 为什么要拆成一个个字符：光有 `value` 看不出光标在哪。
 * 孩子用左右键移动时，得让他看见光标走到哪了 ——
 * 否则「按左键没反应」会被当成坏了。
 *
 * 顺带支持点击定位：触屏上没有方向键，点哪个字符就停到哪儿
 * （点在字符左半边＝插在它前面，右半边＝插在它后面）。
 */
export function TypedText({
  value,
  cursor,
  caret = true,
  onMove,
}: {
  value: string
  cursor: number
  /** 答完题之后不用显示光标 */
  caret?: boolean
  /** 点击定位。不传就不响应点击 */
  onMove?: (index: number) => void
}) {
  if (!caret && !onMove) return <>{value}</>

  const chars = Array.from(value)
  const at = Math.max(0, Math.min(cursor, chars.length))

  const marker = (
    <span
      aria-hidden
      onClick={(e) => {
        e.stopPropagation()
        onMove?.(at)
      }}
      className="caret-blink mx-[1px] inline-block h-[1.05em] w-[2px] rounded-full bg-brand-500 align-middle"
    />
  )

  return (
    <>
      {chars.map((ch, i) => (
        <Fragment key={i}>
          {i === at && marker}
          <span
            onClick={
              onMove
                ? (e) => {
                    const r = e.currentTarget.getBoundingClientRect()
                    onMove(e.clientX < r.left + r.width / 2 ? i : i + 1)
                  }
                : undefined
            }
            className={onMove ? 'cursor-text' : undefined}
          >
            {ch}
          </span>
        </Fragment>
      ))}
      {at >= chars.length && marker}
    </>
  )
}
