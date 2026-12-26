import { useEffect, useMemo, useRef, useState } from 'react'
import type { Person, WordEntry } from '../types'
import { PERSON_LABEL } from '../types'
import { estimateDuration, speak } from '../lib/speech'
import { useTyping } from '../lib/useTyping'
import { useEditableText } from '../lib/useEditableText'
import { blankOut, checkSpelling, normalize } from '../lib/spell'
import type { SpellIssue } from '../lib/spell'
import { LetterKeyboard } from './LetterKeyboard'
import { KeyFingerMap } from './KeyFingerMap'
import { TypedText } from './TypedText'

interface TrainerProps {
  entry: WordEntry
  candidates: WordEntry[]
  hint?: boolean
  /** 桌面端可收起屏幕键盘 */
  showKeyboard?: boolean
  /** 严格校核大小写和空格（英语词书）。关掉则回到宽松判定 */
  strict?: boolean
  /** usedHint：答题前听过发音。拼对了也只能算半掌握 */
  /**
   * skipped：这一关没真写，是上一关已经证明会了、按回车跳过的。
   * 也按半掌握记 —— 这个环节本身没有新证据，不该给满分。
   */
  onDone: (
    correct: boolean,
    input?: string,
    usedHint?: boolean,
    skipped?: boolean,
  ) => void
}

/**
 * 答完给结果。标点（连字符、撇号、句点）一律不苛求 —— 词表里有
 * "Washington, D.C."、"Mid-Autumn Festival" 这类词，键盘上没句点逗号。
 *
 * 大小写和空格错的时候要单独点出来：只显示"正确拼写"的话，孩子看着
 * `india` 和 `India` 一模一样，根本不知道自己错在哪。
 */
function ResultBanner({
  ok,
  word,
  phonetic,
  note,
  article,
  pos,
  accentOnly,
  issues = [],
  skipped,
}: {
  ok: boolean
  word: string
  /** 英语显示音标；西语不显示（西语拼写即发音，教材也不标） */
  phonetic?: string
  note?: string
  /** 西语的冠词 el / la，比音标有用得多 —— 性数才是西语要记的东西 */
  article?: string
  pos?: string
  /** 字母对但重音写错了 */
  accentOnly?: boolean
  /** 严格模式下判错的具体原因 */
  issues?: SpellIssue[]
  /** 这一关是回车跳过的 —— 不能显示成"答对了"，那是上一关的功劳 */
  skipped?: boolean
}) {
  const meta = article ? `${article} ${word}${pos ? ` · ${pos}` : ''}` : (phonetic ?? '')
  return (
    <div
      className={`pop mt-4 rounded-card px-4 py-3 short:mt-2.5 short:px-3 short:py-2 land:py-1.5 ${
        ok ? 'bg-ok-soft text-[#0f6e56]' : 'bg-bad-soft text-[#a32d2d]'
      }`}
    >
      <div className="text-[15px] font-medium">
        {ok
          ? skipped
            ? '跳过了（上一关拼对了）'
            : '答对了'
          : `正确拼写：${article ? `${article} ${word}` : word}`}
      </div>
      {meta && <div className="mt-0.5 text-[12px] opacity-80">{meta}</div>}
      {accentOnly && (
        <div className="mt-1.5 text-[11px] opacity-80">
          字母都对，注意重音符号：{word}
        </div>
      )}
      {issues.includes('case') && (
        <div className="mt-1.5 text-[11px] opacity-80">
          字母都对，注意大小写：{word}
        </div>
      )}
      {issues.includes('space') && (
        <div className="mt-1.5 text-[11px] opacity-80">
          字母都对，注意空格：{word}
        </div>
      )}
      {note && <div className="mt-1.5 text-[11px] opacity-60">{note}</div>}
    </div>
  )
}

/**
 * 答完之后的推进按钮。
 *
 * 回车等价于点它 —— 孩子一路键盘做过来，最后要抬手去戳屏幕上这个按钮
 * 很别扭。用 ref 存回调是为了让监听只注册一次：onClick 每次渲染都是新的
 * 箭头函数，直接进依赖数组的话每帧都要摘了重新挂。
 *
 * 不会和打字输入抢回车：那边的监听在 enabled 为 false 时根本不注册，
 * 而这个按钮只在答完之后才出现，两者不会同时活着。
 */
function NextButton({ label, onClick }: { label: string; onClick: () => void }) {
  const cbRef = useRef(onClick)
  cbRef.current = onClick

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.metaKey || e.ctrlKey || e.altKey) return
      e.preventDefault()
      cbRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-neutral-900 text-[14px] text-white active:bg-neutral-700 short:mt-2 short:h-10"
    >
      {label}
      {/* 不标注的话没人知道能按回车 */}
      <span className="rounded border border-white/25 px-1.5 py-px text-[10px] font-normal text-white/50">
        Enter
      </span>
    </button>
  )
}

/**
 * 答对之后的流转：等语音读完再进下一关，不抢孩子的耳朵。
 * 同时给一个"继续"按钮，读得慢或者不想等可以直接跳过。
 */
function useAdvance(onDone: TrainerProps['onDone']) {
  const fired = useRef(false)
  const timer = useRef<number | null>(null)

  const clear = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
  }

  const arm = (
    text: string,
    audio: { audioId: string; kind?: 'word' | 'example' },
    rate: number,
    correct: boolean,
    input: string,
    usedHint: boolean,
    skipped = false,
  ) => {
    fired.current = false
    const finish = () => {
      if (fired.current) return
      fired.current = true
      clear()
      onDone(correct, input, usedHint, skipped)
    }
    speak(text, { ...audio, rate, onEnd: finish })
    // 兜底：iOS Safari 偶尔不回调 onend，别让界面卡死
    timer.current = window.setTimeout(finish, estimateDuration(text, rate) + 800)
    return finish
  }

  const manual = (
    correct: boolean,
    input: string,
    usedHint: boolean,
    skipped = false,
  ) => {
    fired.current = true
    clear()
    onDone(correct, input, usedHint, skipped)
  }

  return { arm, manual, clear }
}

function TypingHint() {
  // 手机上本来就只有屏幕键盘，这句提示没信息量，矮屏直接省掉 —— 一屏放得下更要紧
  // 但电脑 / iPad 上不隐藏：改错只能从末尾删是以前的老毛病，得告诉孩子能按方向键
  return (
    <div className="mt-2 text-center text-[11px] leading-relaxed text-neutral-300 short:hidden">
      可以直接敲键盘，也可以点下面的字母
      <br />
      输错了按 ← → 移光标，或直接点那个字母
    </div>
  )
}

/** 一个不起眼的"提前听"入口：用了会记一笔，本次只算半掌握 */
function PeekButton({ used, onClick }: { used: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`mt-3 h-9 w-full rounded-lg text-[12px] short:mt-2 short:h-8 ${
        used
          ? 'bg-neutral-100 text-neutral-400'
          : 'bg-white text-neutral-400 ring-1 ring-black/5 active:bg-neutral-50'
      }`}
    >
      {used ? '已经听过了（本次算半掌握）' : '实在不会？先听一遍'}
    </button>
  )
}

/** 环节一：拼写 —— 先自己拼，写完再听发音验证 */
export function SpellTrainer({ entry, hint, strict = false, showKeyboard = true, onDone }: TrainerProps) {
  // 带光标：输错的字母不用一路删到末尾，左右键挪过去改
  const ed = useEditableText(40)
  const value = ed.value
  const [checked, setChecked] = useState(false)
  const [ok, setOk] = useState(false)
  const [usedHint, setUsedHint] = useState(false)
  /** 字母都对，只是重音符号写错了 */
  const [accentOnly, setAccentOnly] = useState(false)
  /** 严格模式下错在大小写还是空格，用于针对性提示 */
  const [issues, setIssues] = useState<SpellIssue[]>([])
  const { arm, manual, clear } = useAdvance(onDone)
  // 必须用 ref：submit 里赋值后会触发 re-render，
  // 用普通变量的话按钮的 onClick 闭包会拿到 null，点了没反应
  const finishRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    ed.reset()
    setChecked(false)
    setOk(false)
    setUsedHint(false)
    setAccentOnly(false)
    setIssues([])
    return () => clear()
  }, [entry.id])

  const submit = () => {
    if (checked || value.trim() === '') return
    const r = checkSpelling(value, entry.word, strict)
    setChecked(true)
    setOk(r.ok)
    setAccentOnly(r.accentOnly)
    setIssues(r.issues)
    // 重音写错也算过，但和"听了提示"一样按半掌握记，别让孩子觉得重音无所谓
    const penalized = usedHint || r.accentOnly
    // 写完才发音：让孩子先自己拼，再用耳朵验证
    if (r.ok) {
      finishRef.current = arm(entry.word, { audioId: entry.id }, 0.9, true, value, penalized)
    } else {
      speak(entry.word, { audioId: entry.id })
    }
  }

  useTyping({
    enabled: !checked,
    onChar: ed.type,
    onBackspace: ed.backspace,
    onLeft: ed.left,
    onRight: ed.right,
    onDelete: ed.del,
    onHome: ed.home,
    onEnd: ed.end,
    onSubmit: submit,
  })

  const letterCount = entry.word.replace(/[^a-zA-Z]/g, '').length

  // 手机横屏（land）：卡片和键盘左右分栏。这时候高度不再是瓶颈，
  // 键盘能占满右半屏的高度，键跟着变大 —— 见 index.css 里的 land 尺寸档
  return (
    <div className="flex flex-col land:flex-row land:gap-4">
      <div className="rounded-card bg-white p-5 shadow-sm ring-1 ring-black/5 short:p-3.5 land:w-2/5 land:flex-none land:p-3">
        {/* 答完之后这行引导语就没用了，收掉能省一行 —— 手机上每一行都换算成键高 */}
        {!checked && (
          <div className="text-[12px] tracking-wide text-neutral-400">
            根据意思，拼出这个单词
          </div>
        )}
        {/* 词性并到中文同一行，不再单独占一行 */}
        <div className="mt-2 text-[22px] font-medium text-neutral-900 short:mt-0.5 short:text-[19px]">
          {entry.cn}
          {entry.pos && (
            <span className="ml-2 align-middle text-[12px] font-normal text-neutral-400">
              {entry.pos}
            </span>
          )}
        </div>

        <div
          className={`mt-4 flex min-h-[52px] items-center justify-center rounded-xl border-2 px-3 text-center text-[20px] tracking-widest short:mt-2.5 short:min-h-[44px] short:text-[18px] ${
            checked
              ? ok
                ? 'border-ok bg-ok-soft text-[#0f6e56]'
                : 'shake border-bad bg-bad-soft text-[#a32d2d]'
              : 'border-neutral-200 bg-neutral-50'
          }`}
        >
          {value ? (
            <TypedText
              value={value}
              cursor={ed.cursor}
              caret={!checked}
              onMove={checked ? undefined : ed.moveTo}
            />
          ) : (
            <span className="text-[13px] tracking-normal text-neutral-300">
              拼出这个单词
            </span>
          )}
        </div>

        {/* 键位图标哪根手指管哪个键。只在电脑上有（组件内部判断）——
            手机有屏幕键盘不需要，挤地方；电脑上没有屏幕键盘，这张图是唯一参照。
            放在输入框正下方，打字时眼睛就在输入框和键盘之间来回。
            答完就收起来，那会儿已经不用打字了 */}
        {!checked && <KeyFingerMap />}

        {hint && !checked && (
          <div className="mt-2 text-center text-[12px] text-neutral-400 short:mt-1.5">
            提示：{entry.word[0]} … （{letterCount} 个字母）
          </div>
        )}
        {!checked && <TypingHint />}
        {!checked && (
          <PeekButton
            used={usedHint}
            onClick={() => {
              setUsedHint(true)
              speak(entry.word, { audioId: entry.id, rate: 0.7 })
            }}
          />
        )}

        {/* 横屏时答案卡片和按钮并排 —— 竖着排会把按钮顶到固定导航栏底下 */}
        {checked && (
          <div className="land:flex land:items-start land:gap-3">
            <div className="land:min-w-0 land:flex-1">
              <ResultBanner
                ok={ok}
                word={entry.word}
                phonetic={entry.phoneticUk}
                note={entry.note}
                article={entry.article}
                pos={entry.pos}
                accentOnly={accentOnly}
                issues={issues}
              />
            </div>
            <div className="land:w-44 land:shrink-0">
              {ok ? (
                <NextButton label="继续" onClick={() => finishRef.current?.()} />
              ) : (
                <NextButton
                  label="我记住了，下一个"
                  onClick={() => manual(false, value, usedHint || accentOnly)}
                />
              )}
            </div>
          </div>
        )}
      </div>

      <div className="mt-5 land:mt-0 land:flex-1 land:min-w-0 land:self-start">
        <LetterKeyboard
          disabled={checked}
          onKey={ed.type}
          onBackspace={ed.backspace}
          onSubmit={submit}
          visible={showKeyboard}
          lang={entry.lang}
          allowCase={strict}
          resetKey={entry.id}
        />
      </div>
    </div>
  )
}

/**
 * 环节二：例句 —— 先把句子补完整，再听整句验证。
 *
 * canSkip：拼写关（第一遍）已经写对了。这时候再让他把同一个词敲一遍没意义，
 * 直接按回车就能过；拼错了则必须老老实实写一遍 —— 错过的词要多写一次才记得住。
 */
export function ExampleTrainer({
  entry,
  showKeyboard = true,
  canSkip = false,
  strict = false,
  onDone,
}: TrainerProps & { canSkip?: boolean }) {
  const ed = useEditableText(40)
  const value = ed.value
  const [checked, setChecked] = useState(false)
  const [ok, setOk] = useState(false)
  const [usedHint, setUsedHint] = useState(false)
  /** 字母都对，只是重音符号写错了 */
  const [accentOnly, setAccentOnly] = useState(false)
  /** 严格模式下错在大小写还是空格，用于针对性提示 */
  const [issues, setIssues] = useState<SpellIssue[]>([])
  /** 这一关是按回车跳过的，不是真写了一遍 */
  const [skipped, setSkipped] = useState(false)
  const { arm, manual, clear } = useAdvance(onDone)
  const finishRef = useRef<(() => void) | null>(null)

  const { text, blanked } = useMemo(
    () => blankOut(entry.exampleEn, entry.word),
    [entry.id],
  )

  useEffect(() => {
    ed.reset()
    setChecked(false)
    setOk(false)
    setUsedHint(false)
    setAccentOnly(false)
    setIssues([])
    setSkipped(false)
    return () => clear()
  }, [entry.id])

  const submit = () => {
    if (checked) return
    // 空着按回车：拼写关已经写对了才放行，否则还是得写一遍
    if (value.trim() === '') {
      if (!canSkip) return
      setChecked(true)
      setOk(true)
      setSkipped(true)
      finishRef.current = arm(
        entry.exampleEn,
        { audioId: entry.id, kind: 'example' },
        0.9,
        true,
        '',
        false,
        true,
      )
      return
    }
    const r = checkSpelling(value, entry.word, strict)
    setChecked(true)
    setOk(r.ok)
    setAccentOnly(r.accentOnly)
    setIssues(r.issues)
    // 重音写错也算过，但和"听了提示"一样按半掌握记，别让孩子觉得重音无所谓
    const penalized = usedHint || r.accentOnly
    // 填完才读整句，否则等于把答案念出来了
    if (r.ok) {
      finishRef.current = arm(entry.exampleEn, { audioId: entry.id, kind: 'example' }, 0.9, true, value, penalized)
    } else {
      speak(entry.exampleEn, { audioId: entry.id, kind: 'example' })
    }
  }

  useTyping({
    enabled: !checked,
    onChar: ed.type,
    onBackspace: ed.backspace,
    onLeft: ed.left,
    onRight: ed.right,
    onDelete: ed.del,
    onHome: ed.home,
    onEnd: ed.end,
    onSubmit: submit,
  })

  // 手机横屏（land）：卡片和键盘左右分栏。这时候高度不再是瓶颈，
  // 键盘能占满右半屏的高度，键跟着变大 —— 见 index.css 里的 land 尺寸档
  return (
    <div className="flex flex-col land:flex-row land:gap-4">
      <div className="rounded-card bg-white p-5 shadow-sm ring-1 ring-black/5 short:p-3.5 land:w-2/5 land:flex-none land:p-3">
        <div className="text-[12px] tracking-wide text-neutral-400">
          放进句子里，这个词怎么用
        </div>

        <div className="mt-3 rounded-xl bg-neutral-50 p-4 short:mt-2 short:p-2.5 land:mt-2 land:p-2">
          <div className="text-[15px] leading-relaxed text-neutral-800 short:text-[14px] short:leading-snug">
            {blanked ? text : entry.exampleEn}
          </div>
          <div className="mt-2 text-[13px] leading-relaxed text-neutral-500 short:mt-0.5 short:text-[12px] short:leading-snug">
            {entry.exampleCn}
          </div>
        </div>

        {/* 上面已经写了「放进句子里，这个词怎么用」，这句是重复的，矮屏去掉 */}
        <div className="mt-4 text-[13px] text-neutral-500 short:hidden">
          {blanked ? '把句子补完整：' : '写出这个句子里的生词：'}
        </div>

        <div
          className={`mt-2 flex min-h-[52px] items-center justify-center rounded-xl border-2 px-3 text-center text-[20px] tracking-widest short:min-h-[44px] short:text-[18px] land:min-h-[40px] land:text-[18px] ${
            checked
              ? ok
                ? 'border-ok bg-ok-soft text-[#0f6e56]'
                : 'shake border-bad bg-bad-soft text-[#a32d2d]'
              : 'border-neutral-200 bg-neutral-50'
          }`}
        >
          {value ? (
            <TypedText
              value={value}
              cursor={ed.cursor}
              caret={!checked}
              onMove={checked ? undefined : ed.moveTo}
            />
          ) : (
            <span className="text-[13px] tracking-normal text-neutral-300">
              {canSkip ? '按 ⏎ 跳过，或再写一遍' : '拼写单词'}
            </span>
          )}
        </div>

        {/* 键位图。第三关也要打同样的字，参照图得跟着来。
            只在电脑上有（组件内部判断），手机有屏幕键盘不需要 */}
        {!checked && <KeyFingerMap />}

        {!checked &&
          (canSkip ? (
            <div className="mt-2 text-center text-[12px] text-brand-600 short:mt-1.5">
              上一关拼对了 —— 直接按 ⏎ 过，不用再写一遍
            </div>
          ) : (
            <TypingHint />
          ))}
        {/* 能跳过也照样留着"先听一遍" —— 那是独立的功能，
            想把句子听清楚再决定跳不跳，是他的自由 */}
        {!checked && (
          <PeekButton
            used={usedHint}
            onClick={() => {
              setUsedHint(true)
              speak(entry.exampleEn, { audioId: entry.id, kind: 'example' })
            }}
          />
        )}

        {/* 同上：横屏并排，避免按钮被底部固定导航栏盖住 */}
        {checked && (
          <div className="land:flex land:items-start land:gap-3">
            <div className="land:min-w-0 land:flex-1">
              <ResultBanner
                ok={ok}
                word={entry.word}
                phonetic={entry.phoneticUk}
                note={entry.note}
                article={entry.article}
                pos={entry.pos}
                accentOnly={accentOnly}
                issues={issues}
                skipped={skipped}
              />
            </div>
            <div className="land:w-44 land:shrink-0">
              {ok ? (
                <NextButton label="继续" onClick={() => finishRef.current?.()} />
              ) : (
                <NextButton
                  label="我记住了，下一个"
                  onClick={() => manual(false, value, usedHint || accentOnly)}
                />
              )}
            </div>
          </div>
        )}
      </div>

      <div className="mt-5 land:mt-0 land:flex-1 land:min-w-0 land:self-start">
        <LetterKeyboard
          disabled={checked}
          onKey={ed.type}
          onBackspace={ed.backspace}
          onSubmit={submit}
          visible={showKeyboard}
          lang={entry.lang}
          allowCase={strict}
          resetKey={entry.id}
        />
      </div>
    </div>
  )
}

/**
 * 环节三：释义 —— 这一关考的就是"听到词能想起意思"，
 * 所以一上来就发音，它不是提示而是题目本身。
 */
export function DefinitionTrainer({ entry, candidates, onDone }: TrainerProps) {
  const [picked, setPicked] = useState<string | null>(null)
  const { arm, manual, clear } = useAdvance(onDone)
  const finishRef = useRef<(() => void) | null>(null)

  const options = useMemo(() => {
    const pool = candidates.filter(
      (c) => normalize(c.word) !== normalize(entry.word) && c.cn,
    )
    const shuffled = pool.sort(() => Math.random() - 0.5).slice(0, 3)
    return [entry, ...shuffled].sort(() => Math.random() - 0.5)
  }, [entry.id, candidates.length])

  useEffect(() => {
    setPicked(null)
    const t = window.setTimeout(() => speak(entry.word, { audioId: entry.id }), 220)
    return () => {
      window.clearTimeout(t)
      clear()
    }
  }, [entry.id])

  const choose = (word: string) => {
    if (picked) return
    setPicked(word)
    const correct = normalize(word) === normalize(entry.word)
    if (correct) {
      finishRef.current = arm(entry.word, { audioId: entry.id }, 0.9, true, word, false)
    } else {
      speak(entry.word, { audioId: entry.id })
    }
  }

  /**
   * 数字键 1–4 直接选答案。
   *
   * iPad 外接键盘和 Mac 上比戳屏幕快得多，孩子做题不容易被"找到并点中"
   * 这个过程打断。四个选项刚好对上数字键，不用额外设计别的键位。
   * 不和 useTyping 冲突 —— 那套只吃字母，数字键本来就不会被它处理。
   */
  useEffect(() => {
    if (picked) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const n = Number(e.key)
      if (!Number.isInteger(n) || n < 1 || n > options.length) return
      e.preventDefault()
      choose(options[n - 1].word)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [picked, options])

  return (
    // 这一关没有键盘，横屏时没必要铺满 —— 居中收一收更好读。
    // 但也不能沿用竖屏的 max-w-lg：LearnPage 在横屏放开了宽度限制，
    // 不这里收一下的话四个选项会被拉到八百多像素宽
    <div className="rounded-card bg-white p-5 shadow-sm ring-1 ring-black/5 land:mx-auto land:w-full land:max-w-3xl land:p-4">
      <div className="text-[12px] tracking-wide text-neutral-400">
        听到这个词，是什么意思
      </div>
      {/* 数字键选答案这件事不说明的话没人知道，答完就撤掉省地方 */}
      {!picked && (
        <div className="mt-1 text-[12px] text-neutral-300">
          点选项，或按键盘 1–4
        </div>
      )}

      <button
        type="button"
        onClick={() => speak(entry.word, { audioId: entry.id, rate: 0.7 })}
        className="mt-3 flex h-14 w-full items-center justify-center rounded-xl bg-brand-50 text-[13px] text-brand-600 active:bg-brand-100 land:mt-2 land:h-9"
      >
        再听一遍
      </button>

      {/* 横屏高度紧张，四个选项改排成两行两列，能省下一半的纵向空间 */}
      <div className="mt-4 grid gap-2 land:mt-2 land:grid-cols-2 land:gap-2">
        {options.map((opt, i) => {
          const isAnswer = normalize(opt.word) === normalize(entry.word)
          const chosen = picked === opt.word
          let cls = 'border-neutral-200 bg-white'
          // 序号跟着选项一起变色，答完一眼能看出"该选的是第几个"
          let badgeCls = 'bg-neutral-100 text-neutral-500'
          if (picked) {
            if (isAnswer) {
              cls = 'border-ok bg-ok-soft'
              badgeCls = 'bg-ok text-white'
            } else if (chosen) {
              cls = 'shake border-bad bg-bad-soft'
              badgeCls = 'bg-bad text-white'
            }
          }
          return (
            <button
              key={opt.id}
              type="button"
              disabled={!!picked}
              onClick={() => choose(opt.word)}
              className={`flex items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-[15px] land:py-1.5 ${cls}`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[13px] font-medium tabular-nums ${badgeCls}`}
              >
                {i + 1}
              </span>
              <span>{opt.cn}</span>
            </button>
          )
        })}
      </div>

      {/* 横屏时答案行和按钮并排。竖着排要 112px，正好把按钮顶到固定导航栏
          底下（导航栏 fixed，被盖住就点不到了）；并排只要 52px */}
      {picked && (
        <div className="land:flex land:items-start land:gap-3">
          <div className="pop mt-4 rounded-card bg-neutral-50 px-4 py-3 text-[13px] text-neutral-600 land:mt-3 land:min-w-0 land:flex-1 land:py-1.5">
            {entry.word} · {entry.phoneticUk} · {entry.cn}
          </div>
          <div className="land:w-44 land:shrink-0">
            {normalize(picked) === normalize(entry.word) ? (
              <NextButton label="继续" onClick={() => finishRef.current?.()} />
            ) : (
              <NextButton
                label="我记住了，下一个"
                onClick={() => manual(false, picked, false)}
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * 环节四：动词变位 —— 给出时态和人称，写出变位形式。
 *
 * 一次只考 3 个人称：5 个全填太累，而且抽着考更能暴露真正没掌握的那个。
 * 时态随机挑一个 —— 这关的身份是"这个动词"，不是"这个动词的某个时态"。
 *
 * 只给动词词条用（非动词没有 conjugations，环节列表里根本不会出现这一关，
 * 见 core/queue.ts 的 activeSkillsFor）。
 */
export function ConjugationTrainer({
  entry,
  showKeyboard = true,
  onDone,
}: TrainerProps) {
  const sets = entry.conjugations ?? []

  // 整关只挑一次，重渲染不换题
  const plan = useMemo(() => {
    const set = sets[Math.floor(Math.random() * Math.max(1, sets.length))]
    const pool = (['yo', 'tu', 'el', 'nosotros', 'ellos'] as Person[])
      .sort(() => Math.random() - 0.5)
      .slice(0, 3)
    return { set, pool }
  }, [sets])

  const [i, setI] = useState(0)
  const ed = useEditableText(24)
  const value = ed.value
  const [checked, setChecked] = useState(false)
  const [okNow, setOkNow] = useState(false)
  const [marks, setMarks] = useState<boolean[]>([])

  const person = plan.pool[i]
  const target = plan.set?.forms[person] ?? ''

  const finish = (all: boolean[]) => {
    onDone(all.every(Boolean), all.map((m) => (m ? '1' : '0')).join(''), false)
  }

  const submit = () => {
    if (checked) return
    const good = normalize(value) === normalize(target)
    setOkNow(good)
    setChecked(true)
    setMarks((m) => [...m, good])
    speak(target, {
      audioId: `${entry.id}-${plan.set?.tense}-${person}`,
      rate: 0.75,
    })
  }

  useTyping({
    enabled: !checked,
    onChar: ed.type,
    onBackspace: ed.backspace,
    onLeft: ed.left,
    onRight: ed.right,
    onDelete: ed.del,
    onHome: ed.home,
    onEnd: ed.end,
    onSubmit: submit,
  })

  // 答完停一下让人看清对错，再自动进下一个空 ——
  // 跟其他环节"读完发音自动推进"是一个节奏，不用多点一次
  useEffect(() => {
    if (!checked) return
    const t = setTimeout(() => {
      if (i + 1 < plan.pool.length) {
        setI(i + 1)
        ed.reset()
        setChecked(false)
        setOkNow(false)
      } else {
        finish(marks)
      }
    }, 1300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checked, i])

  if (!plan.set) {
    return (
      <div className="rounded-card bg-white p-5 text-[13px] text-neutral-500">
        这个词没有变位数据
      </div>
    )
  }

  const allDone = marks.length >= plan.pool.length

  return (
    <div className="w-full">
      <div className="rounded-card bg-white p-5 shadow-sm ring-1 ring-black/5">
        {/* 不写关号：关号取决于家长开了几个环节，写死就和顶部进度对不上了。
            另外三个 Trainer 也都是只说事、不报关号 */}
        <div className="text-[12px] tracking-wide text-neutral-400">
          写出这个动词的变位形式
        </div>

        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-[18px] font-medium">{entry.word}</span>
          <span className="text-[13px] text-neutral-500">{entry.cn}</span>
        </div>

        <div className="mt-2 text-[13px] text-neutral-500">
          {plan.set.tenseCn} · {PERSON_LABEL[person]}
          <span className="ml-1 text-[12px] text-neutral-400">
            （第 {i + 1}/{plan.pool.length} 空）
          </span>
        </div>

        <div
          className={`mt-2 flex min-h-[52px] items-center justify-center rounded-xl border-2 px-3 text-center text-[20px] tracking-wide ${
            checked
              ? okNow
                ? 'border-ok bg-ok-soft text-[#0f6e56]'
                : 'shake border-bad bg-bad-soft text-[#a32d2d]'
              : 'border-neutral-200 bg-neutral-50'
          }`}
        >
          {value ? (
            <TypedText
              value={value}
              cursor={ed.cursor}
              caret={!checked}
              onMove={checked ? undefined : ed.moveTo}
            />
          ) : (
            <span className="text-[13px] tracking-normal text-neutral-300">
              写出变位形式
            </span>
          )}
        </div>

        {/* 变位也是要打字的关，参照图得跟着来 */}
        {!checked && <KeyFingerMap />}

        {checked && (
          <div className="pop mt-2 rounded-card bg-neutral-50 px-4 py-2 text-[13px] text-neutral-600">
            {okNow ? (
              <span className="text-[#0f6e56]">对了</span>
            ) : (
              <span>
                正确写法：<span className="font-medium">{target}</span>
              </span>
            )}
          </div>
        )}

        {allDone && (
          <div className="pop mt-2 rounded-card bg-neutral-50 px-4 py-2">
            <div className="text-[12px] text-neutral-500">
              {entry.word} · {plan.set.tenseCn} 全部人称
            </div>
            {(Object.keys(plan.set.forms) as Person[]).map((p) => (
              <div
                key={p}
                className="mt-0.5 flex justify-between text-[13px] text-neutral-700"
              >
                <span className="text-neutral-400">{PERSON_LABEL[p]}</span>
                <span>{plan.set.forms[p]}</span>
              </div>
            ))}
            {plan.set.rule && (
              <div className="mt-2 rounded-lg bg-ok-soft px-2 py-1 text-[11px] text-[#0f6e56]">
                {plan.set.rule}
              </div>
            )}
          </div>
        )}

        {!allDone && (
          <TypingHint />
        )}
      </div>

      <div className="mt-5">
        <LetterKeyboard
          disabled={checked}
          onKey={ed.type}
          onBackspace={ed.backspace}
          onSubmit={submit}
          visible={showKeyboard}
          lang={entry.lang}
        />
      </div>
    </div>
  )
}
