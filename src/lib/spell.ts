/**
 * 拼写判定。
 *
 * 抽出来单独放一个文件，是因为三条训练都要用，而且这类规则最容易出错 ——
 * 单独成文件才能写测试（scripts 下可以用 esbuild 直接跑）。
 */

/**
 * 比对前先归一：小写、去掉标点和空格。
 *
 * 注意不能写 [^a-z0-9] —— 那个正则会把西语的 ñ 和 á é í ó ú ü 整个删掉，
 * niño 会变成 nio，孩子再怎么拼都不可能对。用 \p{L}\p{N} 匹配所有语言的字母数字。
 */
export function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}]/gu, '')
}

/**
 * 严格比对用：保留大小写和空格，只忽略标点（连字符、撇号、句点）。
 *
 * 连字符不在校核范围内 —— 家长要校核的是「大小写和空格」这两项，
 * 而且屏幕键盘虽然有连字符键，让小学生同时记「Mid-Autumn」的连字符
 * 属于超纲要求。多余空格和首尾空格做折叠，多点一下空格键不该判错。
 */
export function normalizeStrict(s: string) {
  return s
    .normalize('NFC')
    .trim()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/gu, ' ')
}

/** 去掉重音符号，只留字母骨架：niño -> nino、está -> esta */
export function foldAccents(s: string) {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .normalize('NFC')
}

/** 严格模式下判错的具体原因，用来给针对性提示 */
export type SpellIssue = 'case' | 'space'

/**
 * 判定拼写。
 *
 * 西语里重音符号写错（esta vs está）非常常见，手机上打重音也确实麻烦。
 * 一律判错会让孩子反复受挫；一律判对又会养成不写重音的坏习惯。
 * 折中：字母骨架对就算过，但标记 accentOnly —— 上层据此提示一句，
 * 并按"半掌握"记（掌握度封顶 65）。这个折中只在宽松模式给，英语词书
 * 没有重音，开启严格校核时不该再走它。
 *
 * strict = true 时（英语两本词书），字母骨架对还不够，大小写和空格
 * 也要一字不差。返回 issues 说明错在哪，界面据此给提示，别让孩子
 * 盯着"正确拼写"纳闷自己哪儿错了。
 */
export function checkSpelling(
  input: string,
  answer: string,
  strict = false,
): { ok: boolean; accentOnly: boolean; issues: SpellIssue[] } {
  const issues: SpellIssue[] = []
  const a = normalize(input)
  const b = normalize(answer)
  let accentOnly = false

  if (a !== b) {
    if (!strict && a !== '' && foldAccents(a) === foldAccents(b)) {
      accentOnly = true
    } else {
      return { ok: false, accentOnly: false, issues }
    }
  }

  if (strict) {
    const x = normalizeStrict(input)
    const y = normalizeStrict(answer)
    if (x !== y) {
      if (x.toLowerCase() === y.toLowerCase()) {
        issues.push('case')
      } else {
        issues.push('space')
        // 空格错的同时大小写也可能错：把空格去掉再比一次
        const xc = x.replace(/\s/g, '')
        const yc = y.replace(/\s/g, '')
        if (xc.toLowerCase() === yc.toLowerCase() && xc !== yc) {
          issues.push('case')
        }
      }
      return { ok: false, accentOnly: false, issues }
    }
  }

  return { ok: true, accentOnly, issues }
}

/** 把例句里的目标词挖空，找不到就整句展示 */
export function blankOut(sentence: string, word: string) {
  const re = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
  if (!re.test(sentence)) return { text: sentence, blanked: false }
  return { text: sentence.replace(re, '________'), blanked: true }
}
