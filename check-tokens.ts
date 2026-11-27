// 색 직접 사용 검사
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// 예외
const ALLOW = new Set(['src/map/render.ts'])
const bad: string[] = []
const walk = (d: string) => readdirSync(d, { withFileTypes: true }).forEach(e => {
  const p = join(d, e.name)
  if (e.isDirectory()) return walk(p)
  if (!/\.tsx?$/.test(p) || ALLOW.has(p)) return
  readFileSync(p, 'utf8').split('\n').forEach((l, i) => {
    if (/#[0-9a-f]{3,8}\b|\brgba?\(/i.test(l.replace(/\/\/.*$/, ''))) bad.push(`${p}:${i + 1}: ${l.trim().slice(0, 100)}`)
  })
})
walk('src')
if (bad.length) { console.error(`색을 직접 썼습니다 — tokens.css 토큰을 쓰세요:\n${bad.join('\n')}`); process.exit(1) }
console.log('tokens ok')
