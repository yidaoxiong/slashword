import { useState } from 'react'

/**
 * 键盘键位图：标出每个键该用哪根手指。
 *
 * 孩子打字全靠摸。键位图把「该用哪根手指」直接标出来，
 * 比练一百次才有肌肉记忆快得多。
 *
 * 为什么用 SVG 而不是 div 排版：
 * 手机横屏也就 ~390px 宽，10 个 44px 的键放不下（会出血）。
 * SVG 按 viewBox 等比缩放，任何屏宽都刚好放下；分界线也画在同一个
 * SVG 里，坐标和键位严格对得上，不会错位。
 *
 * 为什么展开时用底部抽屉而不是就地展开：
 * 横屏只有 393px 高，就地展开会把卡片顶出屏幕。抽屉浮在最上层，
 * 不占布局，也不影响孩子当前这道题。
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

const ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
]

/** 每个键归哪根手指（QAZ=左小指，WSX=左无名指 …） */
const OWN: Record<string, FingerKey> = {
  q: 'lp', a: 'lp', z: 'lp',
  w: 'lr', s: 'lr', x: 'lr',
  e: 'lm', d: 'lm', c: 'lm',
  r: 'li', f: 'li', v: 'li', t: 'li', g: 'li', b: 'li',
  y: 'ri', h: 'ri', n: 'ri', u: 'ri', j: 'ri', m: 'ri',
  i: 'rm', k: 'rm',
  o: 'rr', l: 'rr',
  p: 'rp',
}

const KW = 36
const GAP = 5
const ROWH = 40
const RY = [8, 54, 100, 146]
const ROW_OFF = [0, 17, 34]
const VBW = 10 * (KW + GAP) + 4
const VBH = RY[3] + ROWH + 8

const LEGEND_ORDER: FingerKey[] = [
  'lp', 'lr', 'lm', 'li', 'ri', 'rm', 'rr', 'rp', 'th',
]

export function KeyFingerMap() {
  const [open, setOpen] = useState(false)

  return (
    <>
      {/* 折叠态就一行，不占地方 —— 手机上每一行都换算成键高 */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-neutral-200 py-1.5 text-[12px] text-neutral-400 active:bg-neutral-50 short:mt-1"
      >
        <span className="text-[13px] leading-none">⌨</span>
        手指分区
      </button>

      {open && (
        <div className="fixed inset-0 z-50">
          <div
            className="absolute inset-0 bg-black/35"
            onClick={() => setOpen(false)}
          />
          <div className="absolute inset-x-0 bottom-0 max-h-[86vh] overflow-auto rounded-t-2xl bg-white px-4 pb-6 pt-3 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-neutral-200" />

            <div className="flex items-center justify-between">
              <div className="text-[14px] font-medium text-neutral-800">
                键盘键位图
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md px-2 py-1 text-[13px] text-neutral-400 active:bg-neutral-50"
              >
                收起
              </button>
            </div>
            <div className="text-[12px] text-neutral-400">
              颜色是手指分区，虚线是左右手分界
            </div>

            <div className="mt-3">
              <svg
                viewBox={`0 0 ${VBW} ${VBH}`}
                style={{ width: '100%', height: 'auto', display: 'block' }}
              >
                {ROWS.map((row, ri) =>
                  row.map((k, i) => {
                    const f = F[OWN[k]]
                    const x = ROW_OFF[ri] + i * (KW + GAP)
                    const y = RY[ri]
                    return (
                      <g key={k}>
                        <rect
                          x={x}
                          y={y}
                          width={KW}
                          height={ROWH}
                          rx={9}
                          fill={f.c}
                        />
                        <text
                          x={x + KW / 2}
                          y={y + ROWH / 2 + 5.5}
                          fontSize={15}
                          fontWeight={500}
                          fill={f.d}
                          textAnchor="middle"
                          fontFamily="-apple-system,sans-serif"
                        >
                          {k.toUpperCase()}
                        </text>
                      </g>
                    )
                  }),
                )}
                {/* 功能键：Shift / 空格 / 退格都归拇指 */}
                <rect
                  x={40}
                  y={RY[3]}
                  width={62}
                  height={ROWH}
                  rx={9}
                  fill={F.th.c}
                />
                <text
                  x={71}
                  y={RY[3] + ROWH / 2 + 5}
                  fontSize={12}
                  fill={F.th.d}
                  textAnchor="middle"
                  fontFamily="-apple-system,sans-serif"
                >
                  ⇧
                </text>
                <rect
                  x={110}
                  y={RY[3]}
                  width={200}
                  height={ROWH}
                  rx={9}
                  fill={F.th.c}
                />
                <text
                  x={210}
                  y={RY[3] + ROWH / 2 + 5}
                  fontSize={13}
                  fill={F.th.d}
                  textAnchor="middle"
                  fontFamily="-apple-system,sans-serif"
                >
                  空格（拇指）
                </text>
                <rect
                  x={318}
                  y={RY[3]}
                  width={58}
                  height={ROWH}
                  rx={9}
                  fill={F.th.c}
                />
                <text
                  x={347}
                  y={RY[3] + ROWH / 2 + 5}
                  fontSize={12}
                  fill={F.th.d}
                  textAnchor="middle"
                  fontFamily="-apple-system,sans-serif"
                >
                  ⌫
                </text>
                {/* 左右手分界：T|G → G|H → B|N 的折线（真实手型，不是直线） */}
                <path
                  d="M 200 10 L 217 56 L 217 102 L 236 142 L 236 184"
                  fill="none"
                  stroke="#c9c5d4"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeDasharray="5 4"
                />
              </svg>
            </div>

            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5">
              {LEGEND_ORDER.map((k) => (
                <div
                  key={k}
                  className="flex items-center gap-1.5 text-[11px] text-neutral-500"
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
        </div>
      )}
    </>
  )
}
