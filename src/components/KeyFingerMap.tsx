import { useEffect, useState } from 'react'

/**
 * 完整键盘的键位图：标出每个键该用哪根手指。
 *
 * **只在电脑（桌面浏览器）显示**，手机上不显示 ——
 * 手机上有屏幕键盘，图形化的手指分区反而挤地方；电脑上没有屏幕键盘，
 * 这张图才是"哪个键归哪根手指"的参照。
 *
 * 直接展开显示在拼写输入框下面，不折叠。电脑屏幕上高度不紧张
 * （没有屏幕键盘占位），折叠起来反而多点一次。
 *
 * 覆盖完整的打字区：数字行 → 字母区 → 功能键行，一共 5 行，
 * 加上 Shift 键上的符号（! @ # …），这样"要打哪个符号按哪个键"也查得到。
 * 没画 Esc / F1–F12 那一行 —— 功能键不参与盲打，指法上没意义。
 */

/** 手指分区配色：底色 + 字色 + 名字 */
const F = {
  lp: { n: '左小指', c: '#F6B8D0', d: '#8C3F63' },
  lr: { n: '左无名指', c: '#A8CBF2', d: '#2C5C96' },
  lm: { n: '左中指', c: '#A5E0BE', d: '#1F6B45' },
  li: { n: '左食指', c: '#F8CF92', d: '#8A5312' },
  ri: { n: '右食指', c: '#CDB2F0', d: '#54348F' },
  rm: { n: '右中指', c: '#9ADFD9', d: '#166B66' },
  rr: { n: '右手无名指', c: '#F4E69A', d: '#7A6512' },
  rp: { n: '右小指', c: '#F5B4B4', d: '#96322F' },
  th: { n: '拇指', c: '#D5D8DF', d: '#5C6270' },
} as const

type FingerKey = keyof typeof F

interface KeyDef {
  /** 键面显示的字 */
  label: string
  /** 占几个单位宽（标准键盘 1u = 一个字母键） */
  w: number
  /** 归哪根手指 */
  f: FingerKey
  /** Shift 键上的符号（有就画在左上角） */
  shift?: string
  /** 字号（多字符的键要小一点） */
  size?: number
}

/** 标准 ANSI 布局，5 行 × 15 单位宽 */
const ROWS: KeyDef[][] = [
  // 数字行
  [
    { label: '`', w: 1, f: 'lp', shift: '~' },
    { label: '1', w: 1, f: 'lp', shift: '!' },
    { label: '2', w: 1, f: 'lr', shift: '@' },
    { label: '3', w: 1, f: 'lm', shift: '#' },
    { label: '4', w: 1, f: 'li', shift: '$' },
    { label: '5', w: 1, f: 'li', shift: '%' },
    { label: '6', w: 1, f: 'ri', shift: '^' },
    { label: '7', w: 1, f: 'ri', shift: '&' },
    { label: '8', w: 1, f: 'rm', shift: '*' },
    { label: '9', w: 1, f: 'rr', shift: '(' },
    { label: '0', w: 1, f: 'rp', shift: ')' },
    { label: '-', w: 1, f: 'rp', shift: '_' },
    { label: '=', w: 1, f: 'rp', shift: '+' },
    { label: '⌫', w: 2, f: 'rp', size: 14 },
  ],
  // 字母上行
  [
    { label: 'Tab', w: 1.5, f: 'lp', size: 11 },
    { label: 'Q', w: 1, f: 'lp' },
    { label: 'W', w: 1, f: 'lr' },
    { label: 'E', w: 1, f: 'lm' },
    { label: 'R', w: 1, f: 'li' },
    { label: 'T', w: 1, f: 'li' },
    { label: 'Y', w: 1, f: 'ri' },
    { label: 'U', w: 1, f: 'ri' },
    { label: 'I', w: 1, f: 'rm' },
    { label: 'O', w: 1, f: 'rr' },
    { label: 'P', w: 1, f: 'rp' },
    { label: '[', w: 1, f: 'rp', shift: '{' },
    { label: ']', w: 1, f: 'rp', shift: '}' },
    { label: '\\', w: 1.5, f: 'rp', shift: '|' },
  ],
  // 字母中行
  [
    { label: 'Caps', w: 1.75, f: 'lp', size: 11 },
    { label: 'A', w: 1, f: 'lp' },
    { label: 'S', w: 1, f: 'lr' },
    { label: 'D', w: 1, f: 'lm' },
    { label: 'F', w: 1, f: 'li' },
    { label: 'G', w: 1, f: 'li' },
    { label: 'H', w: 1, f: 'ri' },
    { label: 'J', w: 1, f: 'ri' },
    { label: 'K', w: 1, f: 'rm' },
    { label: 'L', w: 1, f: 'rr' },
    { label: ';', w: 1, f: 'rp', shift: ':' },
    { label: "'", w: 1, f: 'rp', shift: '"' },
    { label: '回车', w: 2.25, f: 'rp', size: 12 },
  ],
  // 字母下行
  [
    { label: 'Shift', w: 2.25, f: 'lp', size: 11 },
    { label: 'Z', w: 1, f: 'lp' },
    { label: 'X', w: 1, f: 'lr' },
    { label: 'C', w: 1, f: 'lm' },
    { label: 'V', w: 1, f: 'li' },
    { label: 'B', w: 1, f: 'li' },
    { label: 'N', w: 1, f: 'ri' },
    { label: 'M', w: 1, f: 'ri' },
    { label: ',', w: 1, f: 'rm', shift: '<' },
    { label: '.', w: 1, f: 'rr', shift: '>' },
    { label: '/', w: 1, f: 'rp', shift: '?' },
    { label: 'Shift', w: 2.75, f: 'rp', size: 11 },
  ],
  // 底排
  [
    { label: 'Ctrl', w: 1.25, f: 'lp', size: 11 },
    { label: 'Win', w: 1.25, f: 'th', size: 11 },
    { label: 'Alt', w: 1.25, f: 'th', size: 11 },
    { label: '空格', w: 6.25, f: 'th', size: 12 },
    { label: 'Alt', w: 1.25, f: 'th', size: 11 },
    { label: 'Win', w: 1.25, f: 'th', size: 11 },
    { label: '菜单', w: 1.25, f: 'th', size: 11 },
    { label: 'Ctrl', w: 1.25, f: 'rp', size: 11 },
  ],
]

const U = 40 // 1 单位 = 40px（键 36 + 间隙 4）
const KW = 36
const ROW_PITCH = 40
const TOP = 4
const VBW = 15 * U
const VBH = TOP + ROWS.length * ROW_PITCH

const LEGEND_ORDER: FingerKey[] = [
  'lp', 'lr', 'lm', 'li', 'ri', 'rm', 'rr', 'rp', 'th',
]

/**
 * 是不是桌面浏览器。
 *
 * 两个条件都要：
 * - (hover: hover) and (pointer: fine) —— 有真鼠标。触屏设备哪怕接了
 *   键盘也还是 coarse，那种情况不该塞这张图进去挤地方
 * - 宽度 ≥ 1024 —— iPad 横屏正好 1024，不该被算成"电脑"；
 *   笔记本窗口开窄了也自然就不显示了
 */
function isDesktop(): boolean {
  if (typeof window === 'undefined') return false
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches
  return fine && window.innerWidth >= 1024
}

export function KeyFingerMap() {
  const [desktop, setDesktop] = useState(isDesktop)

  // 窗口拉宽拉窄要跟着变 —— 用户在电脑上把窗口拖一半就该收起来
  useEffect(() => {
    const onResize = () => setDesktop(isDesktop())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  if (!desktop) return null

  return (
    <div className="mt-3 rounded-xl bg-neutral-50/70 p-3">
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[12px] font-medium text-neutral-500">
          键盘键位图
        </span>
        <span className="text-[11px] text-neutral-400">
          颜色是手指分区，虚线是左右手分界
        </span>
      </div>

      <div className="mx-auto w-full max-w-[560px]">
        {/*
          宽度随视口高度收：min(100%, 57vh)。
          完整键盘的宽高比约 2.9:1，57vh 对应的就是高度不超过 20vh ——
          矮窗口上整块能省下几十 px，卡片才不会被底部导航栏切到。
          SVG 按 viewBox 等比缩放，键和字不会失真。
        */}
        <svg
          viewBox={`0 0 ${VBW} ${VBH}`}
          style={{
            width: 'min(100%, 57vh)',
            height: 'auto',
            display: 'block',
            margin: '0 auto',
          }}
        >
          {ROWS.map((row, ri) => {
            let unit = 0
            return row.map((k) => {
              const x = unit * U
              unit += k.w
              const y = TOP + ri * ROW_PITCH
              const w = k.w * U - (U - KW)
              const f = F[k.f]
              const fs = k.size ?? 15
              return (
                <g key={`${ri}-${k.label}-${x}`}>
                  <rect x={x} y={y} width={w} height={KW} rx={8} fill={f.c} />
                  {k.shift && (
                    <text
                      x={x + 5}
                      y={y + 11}
                      fontSize={9}
                      fill={f.d}
                      opacity={0.75}
                      fontFamily="-apple-system,sans-serif"
                    >
                      {k.shift}
                    </text>
                  )}
                  <text
                    x={x + w / 2}
                    y={y + (k.shift ? KW / 2 + 7 : KW / 2 + 5.5)}
                    fontSize={fs}
                    fontWeight={500}
                    fill={f.d}
                    textAnchor="middle"
                    fontFamily="-apple-system,sans-serif"
                  >
                    {k.label}
                  </text>
                </g>
              )
            })
          })}
          {/*
            左右手分界（阶梯线）：5|6 → T|Y → G|H → B|N。
            每行的边界位置不一样（数字行的 ` 键也占一个单位），
            所以画成台阶而不是直线。横段落在行与行的空隙里，不压着键。
          */}
          <path
            d="M 238 4 L 238 42 L 258 42 L 258 82 L 268 82 L 268 122 L 288 122 L 288 164"
            fill="none"
            stroke="#b9b5c6"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeDasharray="5 4"
          />
        </svg>
      </div>

      <div className="mt-2 flex flex-wrap justify-center gap-x-2.5 gap-y-0.5">
        {LEGEND_ORDER.map((k) => (
          <div
            key={k}
            className="flex items-center gap-1 text-[10px] text-neutral-500"
          >
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ background: F[k].c }}
            />
            {F[k].n}
          </div>
        ))}
      </div>
    </div>
  )
}
