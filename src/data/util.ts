// 난수 · 노이즈 · 지오 · 표기

export function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const rngOf = (...k: (string | number)[]) => mulberry32(hash(k.join('|')))
export function gauss(r: () => number) {
  return Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r())
}

/** n×n 값 노이즈, 0~1 */
export function valueNoise(n: number, lattice: number, seed: string): Float32Array {
  const r = rngOf(seed), L = lattice + 1
  const g = Float32Array.from({ length: L * L }, r)
  const out = new Float32Array(n * n)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const fx = (x / n) * lattice, fy = (y / n) * lattice
    const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty)
    const a = g[iy * L + ix], b = g[iy * L + ix + 1], c = g[(iy + 1) * L + ix], d = g[(iy + 1) * L + ix + 1]
    out[y * n + x] = (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy
  }
  return out
}
/** 덩어리 노이즈 */
export function blobNoise(n: number, seed: string) {
  const a = valueNoise(n, 4, seed + 'a'), b = valueNoise(n, 11, seed + 'b')
  return a.map((v, i) => v * 0.7 + b[i] * 0.3)
}

// 날짜 (YYYY-MM-DD, UTC)
export const dayMs = 86400000
export const toDay = (d: string) => Date.parse(d + 'T00:00:00Z') / dayMs
export const fromDay = (n: number) => new Date(Math.round(n) * dayMs).toISOString().slice(0, 10)
export const doy = (d: string) => toDay(d) - toDay(d.slice(0, 4) + '-01-01') + 1
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const monthName = (m: number) => MON[m]
export const fmtDate = (d: string) => `${MON[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}, ${d.slice(0, 4)}`
/** 짧은 날짜 표기 */
export const fmtShort = (d: string, ref = '2025') => (d.slice(0, 4) === ref ? `${MON[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}` : fmtDate(d))
export const fmtMonth = (d: string) => `${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`
export const fmtPeriod = (a: string, b: string) => `${fmtDate(a)} – ${fmtDate(b)}`
export const fmtDiff = (days: number) => (days === 0 ? '' : `${days > 0 ? '+' : '−'}${Math.abs(days)}d`)
export const isISODate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) && fromDay(toDay(s)) === s

// 지오
export type LngLat = [number, number]
export function bbox(c: LngLat[]): [number, number, number, number] {
  let a = Infinity, b = Infinity, x = -Infinity, y = -Infinity
  for (const [lng, lat] of c) { a = Math.min(a, lng); b = Math.min(b, lat); x = Math.max(x, lng); y = Math.max(y, lat) }
  return [a, b, x, y]
}
export function centroid(c: LngLat[]): LngLat {
  const [a, b, x, y] = bbox(c)
  return [(a + x) / 2, (b + y) / 2]
}
export function haversine([lng1, lat1]: LngLat, [lng2, lat2]: LngLat) {
  const R = 6371008.8, r = Math.PI / 180
  const dLat = (lat2 - lat1) * r, dLng = (lng2 - lng1) * r
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}
/** 면적 m² */
export function area(c: LngLat[]) {
  if (c.length < 3) return 0
  const lat0 = centroid(c)[1], kx = 111320 * Math.cos((lat0 * Math.PI) / 180), ky = 110540
  let s = 0
  for (let i = 0; i < c.length; i++) {
    const [x1, y1] = c[i], [x2, y2] = c[(i + 1) % c.length]
    s += x1 * kx * (y2 * ky) - x2 * kx * (y1 * ky)
  }
  return Math.abs(s / 2)
}
export function inPolygon([x, y]: LngLat, poly: LngLat[]) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
export function circlePoly(center: LngLat, r: number, n = 64): LngLat[] {
  const [lng, lat] = center
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2
    return [lng + (r * Math.sin(a)) / (111320 * Math.cos((lat * Math.PI) / 180)), lat + (r * Math.cos(a)) / 110540] as LngLat
  })
}

// 단위
export type Units = 'metric' | 'imperial'
export function fmtDistance(m: number, u: Units) {
  if (u === 'imperial') {
    const ft = m * 3.28084
    return ft >= 5280 ? `${(ft / 5280).toFixed(ft >= 52800 ? 0 : 1)} mi` : `${Math.round(ft)} ft`
  }
  return m >= 1000 ? `${(m / 1000).toFixed(m >= 10000 ? 0 : 1)} km` : `${Math.round(m)} m`
}
export function fmtArea(m2: number, u: Units) {
  if (u === 'imperial') return `${(m2 / 2589988).toFixed(1)} mi²`
  const k = m2 / 1e6
  return `${k >= 100 ? k.toFixed(1) : k >= 0.1 ? k.toFixed(1) : k.toFixed(2)} km²`
}
export const fmtCoord = ([lng, lat]: LngLat, d = 4) => `${lat.toFixed(d)}, ${lng.toFixed(d)}`
export const fmtNum = (v: number, unit?: string) => (unit === 'dB' ? v.toFixed(1) : v.toFixed(2)).replace('-', '−')
export const fmtPct = (v: number) => `${Math.round(v * 100)}%`
