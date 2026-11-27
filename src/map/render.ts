// 래스터 → 캔버스
import { N, type Raster } from '../data/mock'
import type { Ramp, State } from '../store'

export const RAMPS: Record<Ramp, number[][]> = {
  gray: [[20, 20, 20], [235, 235, 235]],
  green: [[247, 252, 245], [116, 196, 118], [0, 68, 27]],
  'red-green': [[215, 48, 39], [255, 255, 191], [26, 152, 80]],
}
export function rampAt(ramp: Ramp, t: number) {
  const st = RAMPS[ramp], x = Math.max(0, Math.min(1, t)) * (st.length - 1), i = Math.min(st.length - 2, Math.floor(x)), f = x - i
  return st[i].map((v, k) => v + (st[i + 1][k] - v) * f)
}
export const rampCss = (ramp: Ramp) => `linear-gradient(to right, ${RAMPS[ramp].map(c => `rgb(${c})`).join(', ')})`

const memo = new WeakMap<Raster, Map<string, HTMLCanvasElement>>()
/** 래스터 캔버스 (64×64) */
export function rasterCanvas(R: Raster, layer: State['layer'], range: [number, number], isIndex: boolean): HTMLCanvasElement {
  const key = isIndex ? `i|${layer.ramp}|${range}` : `v|${layer.gain}|${layer.gamma}`
  let m = memo.get(R)
  if (!m) memo.set(R, (m = new Map()))
  const hit = m.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = c.height = N
  const ctx = c.getContext('2d')!, img = ctx.createImageData(N, N)
  if (isIndex || !R.rgb) {
    for (let i = 0; i < N * N; i++) {
      const v = R.values[i]
      if (isNaN(v)) continue
      const [r, g, b] = rampAt(layer.ramp, (v - range[0]) / (range[1] - range[0]))
      img.data.set([r, g, b, 255], i * 4)
    }
  } else {
    const lut = Array.from({ length: 256 }, (_, v) => 255 * Math.min(1, layer.gain * (v / 255)) ** (1 / layer.gamma))
    for (let i = 0; i < N * N; i++) {
      if (!R.rgb[i * 4 + 3]) continue
      img.data.set([lut[R.rgb[i * 4]], lut[R.rgb[i * 4 + 1]], lut[R.rgb[i * 4 + 2]], 255], i * 4)
    }
  }
  ctx.putImageData(img, 0, 0)
  m.set(key, c)
  return c
}

export const SIZE = 512
type P = [number, number]

/** 화면 → 캔버스 좌표 */
export function screenToCanvas(tl: P, tr: P, bl: P) {
  const ax = tr[0] - tl[0], ay = tr[1] - tl[1], bx = bl[0] - tl[0], by = bl[1] - tl[1], det = ax * by - ay * bx
  return ([x, y]: P): P => {
    const dx = x - tl[0], dy = y - tl[1]
    return [((dx * by - dy * bx) / det) * SIZE, ((ax * dy - ay * dx) / det) * SIZE]
  }
}

/** i번째 비교 조각 */
export function wedge(pivot: P, i: number, n: number, R = 6000): P[] {
  const a0 = -Math.PI / 2 + (i / n) * Math.PI * 2, a1 = -Math.PI / 2 + ((i + 1) / n) * Math.PI * 2
  const pts: P[] = [pivot]
  for (let k = 0; k <= 16; k++) {
    const a = a0 + ((a1 - a0) * k) / 16
    pts.push([pivot[0] + Math.cos(a) * R, pivot[1] + Math.sin(a) * R])
  }
  return pts
}
export function sectorAt(pivot: P, pt: P, n: number) {
  const a = Math.atan2(pt[1] - pivot[1], pt[0] - pivot[0]) + Math.PI / 2
  return Math.floor((((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / ((Math.PI * 2) / n)) % n
}

export function composite(out: HTMLCanvasElement, parts: (HTMLCanvasElement | null)[], clip?: { pivot: P; toCanvas: (p: P) => P; hover?: number }) {
  const ctx = out.getContext('2d')!
  ctx.clearRect(0, 0, SIZE, SIZE)
  ctx.imageSmoothingEnabled = false
  parts.forEach((p, i) => {
    if (!p) return
    ctx.save()
    if (clip && parts.length > 1) {
      ctx.beginPath()
      wedge(clip.pivot, i, parts.length).map(clip.toCanvas).forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      ctx.closePath()
      ctx.clip()
    }
    ctx.globalAlpha = clip?.hover !== undefined && clip.hover !== i ? 0.45 : 1
    ctx.drawImage(p, 0, 0, SIZE, SIZE)
    ctx.restore()
  })
}

/** 위성 배경 (합성) */
export function satelliteCanvas(seed: number) {
  const n = 256, c = document.createElement('canvas')
  c.width = c.height = n
  const ctx = c.getContext('2d')!, img = ctx.createImageData(n, n)
  const g = (x: number, y: number, f: number, s: number) => (Math.sin(x * f + s) + Math.sin(y * f * 1.3 + s * 2) + Math.sin((x + y) * f * 0.7 + s * 3)) / 6 + 0.5
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const w = g(x, y, 0.045, seed), u = g(x, y, 0.11, seed + 1) * 0.6 + g(x, y, 0.33, seed + 2) * 0.4
    const col = w < 0.28 ? [32, 52, 92] : u > 0.62 ? [150, 148, 145] : u > 0.4 ? [78, 112, 60] : [150, 132, 96]
    const k = 0.9 + g(x, y, 0.8, seed + 3) * 0.2
    img.data.set([col[0] * k, col[1] * k, col[2] * k, 255], (y * n + x) * 4)
  }
  ctx.putImageData(img, 0, 0)
  return c
}
