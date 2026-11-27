// 영상 목록 · 합성 래스터 · 통계 생성
import { ANALYSIS, FIRE, SOURCE, TODAY, type AOI, type LandCover, type Source } from './catalog.ts'
import { area, bbox, blobNoise, doy, fromDay, gauss, hash, inPolygon, rngOf, toDay, valueNoise, type LngLat } from './util.ts'

export const N = 64

// 영상 목록
export type Img = {
  id: string; source: string; date: string; utc: string; local: string; offset: number
  cloud: number | null; coverTarget: number; seed: string
}
const MONTH_CLOUD = [30, 30, 35, 40, 40, 55, 70, 55, 40, 30, 35, 30]
const HIGH_RES = new Set(['sv2a', 'pleiades', 'k3a', 'spot7'])

export const utcOffset = (aoi: AOI) => {
  const [lng, lat] = aoiCenter(aoi)
  return lat > 33 && lat < 39 && lng > 124 && lng < 131 ? 9 : Math.round(lng / 15)
}
export const aoiCenter = (aoi: AOI): LngLat => {
  if (aoi.kind === 'point') return aoi.coords[0]
  const [a, b, c, d] = bbox(aoi.coords)
  return [(a + c) / 2, (b + d) / 2]
}
export const aoiArea = (aoi: AOI) => (aoi.kind === 'point' ? 0 : area(aoi.coords))

const imgCache = new Map<string, Img[]>()
/** 소스 × AOI 전체 영상 (날짜순) */
export function imagesFor(aoi: AOI, srcId: string): Img[] {
  const key = aoi.id + '|' + srcId
  const hit = imgCache.get(key)
  if (hit) return hit
  const src = SOURCE[srcId], r = rngOf('img', aoi.id, srcId), off = utcOffset(aoi)
  const big = aoiArea(aoi) > 50e6
  const start = toDay(src.start), end = toDay(src.end ?? TODAY), out: Img[] = []
  const phase = hash(aoi.id + srcId) % src.cycle
  for (let k = 0; ; k++) {
    let d = start + phase + k * src.cycle
    if (src.irregular) d += Math.round((r() - 0.5) * 0.4 * src.cycle)
    if (d > end) break
    const drop = r() < 0.05
    const copies = srcId === 'ps' && r() < 0.08 ? 2 : 1
    if (drop || d < start) continue
    for (let c = 0; c < copies; c++) {
      const date = fromDay(d)
      const [hh, mm] = src.utc.split(':').map(Number)
      const minutes = hh * 60 + mm + Math.round((r() - 0.5) * 20) + c * 7
      const loc = (minutes + off * 60 + 1440) % 1440
      const pad = (n: number) => String(n).padStart(2, '0')
      const mean = MONTH_CLOUD[+date.slice(5, 7) - 1]
      const cloud = src.kind === 'SAR' ? null : Math.round(Math.max(0, Math.min(100, mean + gauss(r) * 26)))
      const coverTarget = HIGH_RES.has(srcId) ? (big ? 0.4 + r() * 0.4 : 0.85 + r() * 0.15) : 0.95 + r() * 0.05
      const tag = (aoi.name.split(/\s+/)[0] || 'AOI').toUpperCase().replace(/[^A-Z0-9]/g, '')
      out.push({
        id: `${tag}_${srcId.toUpperCase()}_${date.replace(/-/g, '')}${c ? '_2' : ''}`, source: srcId, date,
        utc: `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`, local: `${pad(Math.floor(loc / 60))}:${pad(loc % 60)}`, offset: off,
        cloud, coverTarget, seed: `${aoi.id}|${srcId}|${date}|${c}`,
      })
    }
  }
  imgCache.set(key, out)
  return out
}

/** 날짜별 한 장 */
export function datedImages(aoi: AOI, srcId: string): Img[] {
  const key = aoi.id + '|' + srcId + '|d'
  const hit = imgCache.get(key)
  if (hit) return hit
  const out: Img[] = []
  for (const im of imagesFor(aoi, srcId)) {
    const last = out[out.length - 1]
    if (last?.date === im.date) { if (im.coverTarget > last.coverTarget) out[out.length - 1] = im }
    else out.push(im)
  }
  imgCache.set(key, out)
  return out
}

export type Filter = { acquired?: [string, string]; maxRes?: number; indices: string[]; maxCloud?: number }
export function filteredImages(aoi: AOI, srcId: string, f: Filter) {
  return datedImages(aoi, srcId).filter(im =>
    (!f.acquired || (im.date >= f.acquired[0] && im.date <= f.acquired[1])) &&
    (f.maxCloud === undefined || (im.cloud !== null && im.cloud <= f.maxCloud)))
}
export function nearest(list: Img[], date: string): Img | undefined {
  if (!list.length) return
  const t = toDay(date)
  let best = list[0], bd = Infinity
  for (const im of list) {
    const d = Math.abs(toDay(im.date) - t)
    if (d < bd || (d === bd && im.date < best.date)) { bd = d; best = im }
  }
  return best
}

// 합성 래스터
export const URBAN = 0, VEG = 1, WATER = 2, BARE = 3, BURNT = 4, CLOUD = 5

type Base = { cover: Uint8Array; spatial: Float32Array; inAoi: Uint8Array; aoiCells: number; burnRank: Float32Array; snow: Float32Array; extent: [number, number, number, number] }
const baseCache = new Map<string, Base>()

/** 그리드 범위 */
export function gridExtent(aoi: AOI): [number, number, number, number] {
  if (aoi.kind === 'point') {
    const [lng, lat] = aoi.coords[0], h = 320
    const dl = h / (111320 * Math.cos((lat * Math.PI) / 180)), dt = h / 110540
    return [lng - dl, lat - dt, lng + dl, lat + dt]
  }
  const [a, b, c, d] = bbox(aoi.coords), px = (c - a) * 0.1, py = (d - b) * 0.1
  return [a - px, b - py, c + px, d + py]
}
const cellLngLat = (ext: number[], x: number, y: number): LngLat => [ext[0] + ((x + 0.5) / N) * (ext[2] - ext[0]), ext[3] - ((y + 0.5) / N) * (ext[3] - ext[1])]

function base(aoi: AOI): Base {
  const key = aoi.id + '|' + aoi.updatedAt
  const hit = baseCache.get(key)
  if (hit) return hit
  const ext = gridExtent(aoi), cover = new Uint8Array(N * N), seed = aoi.id
  const frac: LandCover = aoi.cover ?? [0.35, 0.35, 0.1, 0.2]
  // 피복 배치
  const nW = blobNoise(N, seed + 'w'), nU = blobNoise(N, seed + 'u'), nV = blobNoise(N, seed + 'v')
  const idx = [...Array(N * N).keys()]
  const take = (order: number[], k: number, cls: number) => order.slice(0, Math.round(k)).forEach(i => (cover[i] = cls))
  cover.fill(255)
  take([...idx].sort((a, b) => nW[a] - nW[b]), frac[2] * N * N, WATER)
  take(idx.filter(i => cover[i] === 255).sort((a, b) => nU[b] - nU[a]), frac[0] * N * N, URBAN)
  take(idx.filter(i => cover[i] === 255).sort((a, b) => nV[b] - nV[a]), frac[1] * N * N, VEG)
  for (let i = 0; i < N * N; i++) if (cover[i] === 255) cover[i] = BARE
  if (aoi.kind === 'point') for (let y = 30; y <= 34; y++) for (let x = 30; x <= 34; x++) cover[y * N + x] = VEG

  const r = rngOf('spatial', seed)
  const spatial = Float32Array.from({ length: N * N }, () => gauss(r) * 0.03)
  const inAoi = new Uint8Array(N * N)
  let aoiCells = 0
  if (aoi.kind === 'point') { inAoi[32 * N + 32] = 1; aoiCells = 1 }
  else for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (inPolygon(cellLngLat(ext, x, y), aoi.coords)) { inAoi[y * N + x] = 1; aoiCells++ }
  const b: Base = { cover, spatial, inAoi, aoiCells, burnRank: valueNoise(N, 6, seed + 'burn'), snow: valueNoise(N, 5, seed + 'snow'), extent: ext }
  baseCache.set(key, b)
  return b
}
export const aoiExtent = (aoi: AOI) => base(aoi).extent

/** 산불 */
function burntFraction(aoi: AOI, date: string) {
  if (aoi.id !== FIRE.aoi || date < FIRE.date) return 0
  const t = (toDay(date) - toDay(FIRE.date)) / (toDay(TODAY) - toDay(FIRE.date))
  return 0.25 * (1 - 0.8 * Math.min(1, t))
}
const season = (date: string) => (1 - Math.cos((2 * Math.PI * (doy(date) - 20)) / 365)) / 2
const yearBias = (date: string) => (rngOf('year', date.slice(0, 4))() - 0.5) * 0.06

// 피복별 곡선 [도시, 식생, 물, 나지, 탄 땅, 구름]
function curve(id: string, s: number, yb: number, month: number, snowy: boolean): number[] {
  const veg = (a: number, b: number) => a + (b + (b ? yb : 0)) * s
  switch (id) {
    case 'NDVI': return [0.1, veg(0.3, 0.5), -0.3, 0.15, 0.05, 0.02]
    case 'EVI': case 'SAVI': return [0.1, veg(0.3, 0.5), -0.3, 0.15, 0.05, 0.02].map(v => v * 0.85)
    case 'NDRE': return [0.05, veg(0.18, 0.3), -0.2, 0.08, 0.03, 0.01]
    case 'NDWI': case 'MNDWI': return [-0.15, -0.45 + 0.1 * s, 0.55, -0.2, -0.25, 0.05]
    case 'NDMI': return [-0.05, veg(0.05, 0.35), 0.4, -0.1, -0.3, 0]
    case 'NBR': return [0.05, veg(0.25, 0.4), -0.1, 0.05, -0.35, 0]
    case 'NDBI': return [0.2, -0.25, -0.4, 0.1, 0.15, 0]
    case 'NDSI': return [-0.2, (month === 12 || month <= 2) && snowy ? 0.4 : -0.3, 0.1, -0.2, -0.25, 0.3]
  }
  return [0, 0, 0, 0, 0, 0]
}

export type Raster = {
  values: Float32Array            // 지수 값 (NaN = 자료 없음 · 마스킹)
  rgb?: Uint8ClampedArray          // 표현일 때 RGBA
  cloud: Uint8Array; noData: Uint8Array
  cover: Uint8Array; base: Base
}
const rasterCache = new Map<string, Raster>()

/** 래스터. mask: 구름 마스킹 */
export function raster(aoi: AOI, im: Img, analysisId: string, mask: boolean): Raster {
  const key = `${aoi.id}|${aoi.updatedAt}|${im.seed}|${analysisId}|${mask}`
  const hit = rasterCache.get(key)
  if (hit) return hit
  if (rasterCache.size > 4000) rasterCache.clear()
  const B = base(aoi), src = SOURCE[im.source], a = ANALYSIS[analysisId]
  const r = rngOf('im', im.seed)
  const cover = B.cover.slice()

  // 탄 땅
  const bf = burntFraction(aoi, im.date)
  if (bf > 0) {
    const veg = [...cover.keys()].filter(i => cover[i] === VEG).sort((x, y) => B.burnRank[x] - B.burnRank[y])
    veg.slice(0, Math.round(veg.length * bf)).forEach(i => (cover[i] = BURNT))
  }
  // 촬영 범위
  const noData = new Uint8Array(N * N)
  if (im.coverTarget < 0.999) {
    const w = im.coverTarget, o = rngOf('fp', im.seed)() * (1 - w)
    const x0 = Math.floor(o * N), x1 = Math.ceil((o + w) * N)
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (x < x0 || x >= x1) noData[y * N + x] = 1
  }
  // 구름
  const cloud = new Uint8Array(N * N)
  if (im.cloud) {
    const cn = blobNoise(N, 'cloud' + im.seed), sorted = [...cn].sort((x, y) => y - x)
    const th = sorted[Math.min(N * N - 1, Math.round((im.cloud / 100) * N * N))]
    for (let i = 0; i < N * N; i++) if (cn[i] > th || im.cloud >= 100) cloud[i] = 1
  }
  const coarse = src.resM >= 30
  const values = new Float32Array(N * N).fill(NaN)
  let rgb: Uint8ClampedArray | undefined
  const s = season(im.date), yb = yearBias(im.date), month = +im.date.slice(5, 7)

  if (src.kind === 'SAR') {
    const vvT = [-6, -11 + 2 * s, -20, -14, -14], vhT = [-13, -17 + 3 * s, -26, -22, -22]
    const vv = new Float32Array(N * N), vh = new Float32Array(N * N)
    for (let i = 0; i < N * N; i++) {
      const c = cover[i]
      vv[i] = vvT[c] + (r() - 0.5) * 3 + B.spatial[i] * 10
      vh[i] = vhT[c] + (r() - 0.5) * 3 + B.spatial[i] * 10
    }
    const lin = (db: number) => 10 ** (db / 10)
    for (let i = 0; i < N * N; i++) {
      if (noData[i]) continue
      if (analysisId === 'VHVV') values[i] = vh[i] - vv[i]
      else if (analysisId === 'RVI') values[i] = (4 * lin(vh[i])) / (lin(vv[i]) + lin(vh[i]))
      else values[i] = analysisId === 'VH' ? vh[i] : vv[i]
    }
    if (a.kind === 'visual') {
      rgb = new Uint8ClampedArray(N * N * 4)
      const g = (db: number, lo = -25, hi = 0) => Math.max(0, Math.min(255, ((db - lo) / (hi - lo)) * 255))
      for (let i = 0; i < N * N; i++) {
        if (noData[i]) continue
        const [R, G, Bl] = analysisId === 'dual' ? [g(vv[i]), g(vh[i], -30, -5), g(vv[i] - vh[i], 0, 15)] : [g(values[i]), g(values[i]), g(values[i])]
        rgb.set([R, G, Bl, 255], i * 4)
      }
    }
  } else if (a.kind === 'index') {
    const ct = curve(analysisId, s, yb, month, true), ctNo = analysisId === 'NDSI' ? curve(analysisId, s, yb, month, false) : ct
    for (let i = 0; i < N * N; i++) {
      if (noData[i]) continue
      const isCloud = cloud[i] === 1
      if (isCloud && mask) continue
      const table = analysisId === 'NDSI' && B.snow[i] < 0.6 ? ctNo : ct
      const v = isCloud ? table[CLOUD] : table[cover[i]] + src.bias + B.spatial[i]
      values[i] = Math.max(-1, Math.min(1, v + gauss(r) * 0.02))
    }
    if (coarse) smear(values)
  } else {
    rgb = new Uint8ClampedArray(N * N * 4)
    const palette = colorTable(analysisId, s)
    for (let i = 0; i < N * N; i++) {
      if (noData[i]) continue
      const isCloud = cloud[i] === 1
      const c = isCloud ? palette[CLOUD] : palette[cover[i]]
      const k = 1 + B.spatial[i] * 3 + (r() - 0.5) * 0.08
      rgb.set([c[0] * k, c[1] * k, c[2] * k, 255], i * 4)
    }
    if (coarse) smearRGB(rgb)
  }
  const out: Raster = { values, rgb, cloud, noData, cover, base: B }
  rasterCache.set(key, out)
  return out
}

function smear(v: Float32Array) {
  for (let y = 0; y < N; y += 2) for (let x = 0; x < N; x += 2) {
    const ids = [y * N + x, y * N + x + 1, (y + 1) * N + x, (y + 1) * N + x + 1], ok = ids.filter(i => !isNaN(v[i]))
    if (!ok.length) continue
    const m = ok.reduce((s, i) => s + v[i], 0) / ok.length
    ok.forEach(i => (v[i] = m))
  }
}
function smearRGB(p: Uint8ClampedArray) {
  for (let y = 0; y < N; y += 2) for (let x = 0; x < N; x += 2) {
    const ids = [y * N + x, y * N + x + 1, (y + 1) * N + x, (y + 1) * N + x + 1].filter(i => p[i * 4 + 3])
    for (let c = 0; c < 3; c++) {
      const m = ids.reduce((s, i) => s + p[i * 4 + c], 0) / (ids.length || 1)
      ids.forEach(i => (p[i * 4 + c] = m))
    }
  }
}
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t)
function colorTable(id: string, s: number): number[][] {
  const veg = mix([128, 112, 74], [58, 118, 52], s)
  if (id === 'false') return [[150, 160, 170], mix([150, 110, 100], [215, 40, 50], s), [20, 30, 60], [170, 150, 130], [60, 45, 40], [250, 250, 250]]
  if (id === 'swir') return [[170, 120, 170], mix([90, 140, 70], [40, 190, 60], s), [15, 20, 50], [200, 160, 120], [190, 60, 40], [240, 240, 255]]
  return [[150, 148, 145], veg, [32, 52, 92], [176, 150, 108], [52, 38, 32], [246, 246, 246]]
}

// 통계
export type Stats = {
  mean: number; median: number; min: number; max: number; q1: number; q3: number
  valid: number; masked: number; hist: number[]; n: number; point?: boolean
}
const statCache = new Map<string, Stats | null>()
/** 유효 칸 없으면 null */
export function stats(aoi: AOI, im: Img, idx: string, mask: boolean, range: [number, number] = ANALYSIS[idx].range!): Stats | null {
  const key = `${aoi.id}|${aoi.updatedAt}|${im.seed}|${idx}|${mask}|${range}`
  if (statCache.has(key)) return statCache.get(key)!
  const R = raster(aoi, im, idx, mask), B = R.base, vals: number[] = []
  let masked = 0
  for (let i = 0; i < N * N; i++) {
    if (!B.inAoi[i]) continue
    if (mask && R.cloud[i] && !R.noData[i]) masked++
    if (!isNaN(R.values[i])) vals.push(R.values[i])
  }
  let out: Stats | null = null
  if (vals.length) {
    vals.sort((a, b) => a - b)
    const q = (p: number) => vals[Math.min(vals.length - 1, Math.floor(p * (vals.length - 1) + 0.5))]
    const hist = Array(20).fill(0)
    for (const v of vals) hist[Math.max(0, Math.min(19, Math.floor(((v - range[0]) / (range[1] - range[0])) * 20)))]++
    out = {
      mean: vals.reduce((s, v) => s + v, 0) / vals.length, median: q(0.5), min: vals[0], max: vals[vals.length - 1], q1: q(0.25), q3: q(0.75),
      valid: vals.length / B.aoiCells, masked: masked / B.aoiCells, hist: hist.map(h => h / B.aoiCells), n: vals.length, point: aoi.kind === 'point',
    }
  }
  statCache.set(key, out)
  return out
}
/** AOI 포함률 */
export function coverage(aoi: AOI, im: Img) {
  const R = raster(aoi, im, SOURCE[im.source].kind === 'SAR' ? 'VV' : 'true', false), B = R.base
  let c = 0
  for (let i = 0; i < N * N; i++) if (B.inAoi[i] && !R.noData[i]) c++
  return c / B.aoiCells
}
/** 촬영 범위 테두리 */
export function footprint(aoi: AOI, im: Img): LngLat[] {
  const ext = gridExtent(aoi)
  let [a, b, c, d] = ext
  if (im.coverTarget < 0.999) {
    const w = im.coverTarget, o = rngOf('fp', im.seed)() * (1 - w)
    const x0 = Math.floor(o * N) / N, x1 = Math.ceil((o + w) * N) / N
    const W = c - a
    ;[a, c] = [a + W * x0, a + W * x1]
    const H = d - b
    b -= H * 0.6; d += H * 0.6
  } else {
    const W = c - a, H = d - b
    a -= W * 0.4; c += W * 0.3; b -= H * 0.5; d += H * 0.35
  }
  const sk = im.coverTarget < 0.999 ? 0 : (c - a) * 0.08
  return [[a + sk, d], [c + sk, d], [c - sk, b], [a - sk, b]]
}

export const hasQA = (srcId: string) => SOURCE[srcId].cloudQA
export const sourceOf = (id: string): Source => SOURCE[id]
