#!/usr/bin/env node
/**
 * 重置线上账号的密码。
 *
 * 用法：
 *   node scripts/reset_password.mjs <用户名> <新密码>
 *
 * 密码只在本机处理，不会发到任何地方（脚本直接把新哈希写进 D1，
 * 中间不经过 Worker，也不出现在命令行历史里之外的地方）。
 *
 * 为什么需要它：登录失败时服务端只会说"密码错误"，
 * 而密码是不可逆哈希，没法从库里读出来 —— 只能重置。
 *
 * 做的是两件事：
 *   1. 换一个新的随机盐，重算哈希写回 users 表
 *   2. 删掉该账号的所有会话（改密码后旧设备应该重新登录）
 */

import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const [, , username, password] = process.argv

if (!username || !password) {
  console.error('用法: node scripts/reset_password.mjs <用户名> <新密码>')
  process.exit(1)
}
if (password.length < 4) {
  console.error('密码至少 4 位')
  process.exit(1)
}

/**
 * 找 node 的 bin 目录。
 *
 * 不能直接取 readdir 的最后一个 —— versions 下面还有个 `current` 软链目录，
 * 按名字排序它会排到最后，但那里没有 npx。
 * 所以逐个找真正带 bin/npx 的那个。
 */
function findNodeBin() {
  const base = `${process.env.HOME}/.workbuddy/binaries/node/versions`
  const dirs = readdirSync(base).sort().reverse()
  for (const d of dirs) {
    const bin = `${base}/${d}/bin`
    if (existsSync(`${bin}/npx`)) return bin
  }
  // 退路：系统里的 npx
  return '/usr/local/bin'
}

const nodeBin = findNodeBin()
// 必须用 fileURLToPath，不能用 url.pathname ——
// pathname 会把路径里的空格编码成 %20（"Alex's Work"），
// 拿它当 cwd 会直接 ENOENT，报错还完全看不出是路径的问题
const API_DIR = fileURLToPath(new URL('../api/', import.meta.url))
const WRANGLER = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url))
const DB = 'copilot-checkin'

/**
 * 直接用 node 跑项目里的 wrangler，不走 npx ——
 * npx 是个软链 + `#!/usr/bin/env node` 的 shebang，
 * 从别的进程 spawn 时会因为找不到解释器报 ENOENT，很莫名其妙。
 */
function d1(sql) {
  const out = execFileSync(
    `${nodeBin}/node`,
    [WRANGLER, 'd1', 'execute', DB, '--remote', '--command', sql],
    { cwd: API_DIR, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  )
  return out
}

const salt = randomBytes(16).toString('hex')
const hash = createHash('sha256').update(salt + password).digest('hex')

// 用户名在库里是小写的（注册时就 lower 了），按小写找
const key = username.trim().toLowerCase()

const before = d1(
  `SELECT id, username FROM users WHERE username = '${key.replace(/'/g, "''")}'`,
)
if (!before.includes('"results"') || before.includes('"results": []')) {
  console.error(`库里没有这个用户名：${key}`)
  console.error('现有用户名：')
  console.error(d1('SELECT username FROM users ORDER BY id').replace(/\s+/g, ' '))
  process.exit(1)
}

d1(
  `UPDATE users SET salt = '${salt}', hash = '${hash}' WHERE username = '${key.replace(/'/g, "''")}'`,
)
const sessions = d1(
  `DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE username = '${key.replace(/'/g, "''")}')`,
)

console.log(`✓ 已重置 ${key} 的密码`)
console.log('  新盐：' + salt)
console.log('  该账号的旧会话已全部注销，需要用新密码重新登录')

// 顺手确认一下确实写进去了（不回显哈希，只比对长度和是否更新成功）
const check = d1(`SELECT LENGTH(salt) AS s, LENGTH(hash) AS h FROM users WHERE username = '${key.replace(/'/g, "''")}'`)
console.log('  校验：' + check.replace(/\s+/g, ' ').match(/"s": \d+,[\s\S]*?"h": \d+/)?.[0]?.replace(/[\s\S]*?"s"/, '"salt_len"').replace(/[\s\S]*?"h"/, '"hash_len"') ?? '见上')
