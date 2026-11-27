// 지도 · 오버레이
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { Minus, Plus, Trash } from 'lucide-react'
import { useEffect, useMemo, useReducer, useRef, useState, type PointerEvent as RPE } from 'react'
import { flushSync } from 'react-dom'
import { ANALYSIS, SOURCE, defaultAnalysis, unsupported, type AOI } from '../data/catalog'
import { aoiExtent, datedImages, footprint, hasQA, nearest, raster, type Img } from '../data/mock'
import { area, bbox, circlePoly, fmtCoord, fmtDiff, fmtDistance, fmtShort, haversine, inPolygon, toDay, type LngLat } from '../data/util'
import { cn } from '@/lib/utils'
import { OUT, type Layout } from '../layout'
import {
  addAoi, analysisFor, appliedAoi, compareTargets, displayRange, finishMeasure, get, pushEdit, set, snap, updateAoi, useStore, wsImages, type State,
} from '../store'
import { Btn, Mark, Spinner, Tip, markColor, useLagged } from '../ui'
import { SIZE, composite, rasterCanvas, satelliteCanvas, screenToCanvas, sectorAt } from './render'

// 워커 경로
maplibregl.setWorkerUrl(workerUrl)

/** CSS 변수 값 읽기 */
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

/** 지도 위 라벨 */
export const mapLabel = (strong?: boolean, x = '-translate-x-1/2') => cn(
  'absolute flex h-[22px] -translate-y-1/2 items-center gap-1 rounded-full border-[1.5px] bg-background px-2 text-sub leading-[19px] whitespace-nowrap',
  strong ? 'border-foreground font-bold text-foreground' : 'border-muted-foreground text-muted-foreground', x,
)
/** 글자 흰 테두리 */
const halo = '[text-shadow:0_0_3px_var(--background),0_0_3px_var(--background)]'
/** 지도 위 삭제 버튼 */
const delBtn = 'pointer-events-auto absolute left-full ml-1.5 border border-border-strong bg-background'

export let map: maplibregl.Map | undefined
let lay: Layout

/** 가용 영역에 맞춰 이동 */
export function zoomTo(b: [number, number, number, number], onlyIfNeeded = false) {
  if (!map) return
  const u = lay.usable
  if (onlyIfNeeded) {
    const p1 = map.project([b[0], b[3]]), p2 = map.project([b[2], b[1]])
    const w = Math.abs(p2.x - p1.x), h = Math.abs(p2.y - p1.y)
    if (p1.x >= u.left && p2.x <= u.right && p1.y >= u.top && p2.y <= u.bottom && (w > 40 || h > 40)) return
  }
  const pad = { left: u.left + 48, right: lay.W - u.right + 48, top: u.top + 48, bottom: lay.H - u.bottom + 48 }
  if (pad.left + pad.right > lay.W - 40 || pad.top + pad.bottom > lay.H - 40) return map.fitBounds(b, { padding: 48, duration: 600, maxZoom: 16 })
  map.fitBounds(b, { padding: pad, duration: 600, maxZoom: 16 })
}
export const aoiBounds = (a: AOI): [number, number, number, number] => {
  if (a.kind === 'point') { const [x, y] = a.coords[0]; return [x - 0.004, y - 0.003, x + 0.004, y + 0.003] }
  return bbox(a.coords)
}

type Part = { img: Img; analysis: string; mask: boolean } | null
/** 지도에 그릴 영상 */
export function mapParts(s: State): { aoi?: AOI; parts: Part[] } {
  const aoi = appliedAoi(s)
  if (!aoi) return { parts: [] }
  const mk = (img: Img | undefined, src: string): Part => {
    if (!img) return null
    const a = analysisFor(s, src), an = ANALYSIS[a.id]
    if (unsupported(SOURCE[src], an)) return null
    return { img, analysis: a.id, mask: an.kind === 'index' && a.cloudMask && hasQA(src) }
  }
  if (s.screen === 'data' && s.preview) {
    const img = datedImages(aoi, s.preview.sourceId).find(i => i.date === s.preview!.date)
    return { aoi, parts: img ? [{ img, analysis: defaultAnalysis(SOURCE[img.source].kind), mask: false }] : [] }
  }
  if (s.screen !== 'workspace' || !s.activeSourceId) return { aoi, parts: [] }
  if (s.compare) return { aoi, parts: compareTargets(s).map(t => mk(nearest(wsImages(s, t.sourceId), t.date), t.sourceId)) }
  return { aoi, parts: [mk(snap(s, s.activeSourceId, s.currentDate!), s.activeSourceId)] }
}

const STYLE = 'https://tiles.openfreemap.org/styles/positron'
type P = [number, number]

export function MapView({ layout }: { layout: Layout }) {
  lay = layout
  const s = useStore()
  const el = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const [, tick] = useReducer(x => x + 1, 0)
  const [cursor, setCursor] = useState<LngLat | null>(null)
  const [live, setLive] = useState<{ id: string; coords: LngLat[]; circle?: AOI['circle']; measure?: boolean } | null>(null)
  const [pivotDrag, setPivotDrag] = useState(false)
  const out = useMemo(() => Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), [])
  const basemapLayers = useRef<{ id: string; symbol: boolean }[]>([])

  // 초기화
  useEffect(() => {
    const m = new maplibregl.Map({
      container: el.current!, style: STYLE, center: [127.0, 37.52], zoom: 10.3, minZoom: 3, maxZoom: 18,
      attributionControl: { compact: true }, doubleClickZoom: true, dragRotate: false, pitchWithRotate: false,
    })
    m.touchZoomRotate.disableRotation()
    map = m
    if (import.meta.env.DEV) Object.assign(window, { shMap: m, shZoom: zoomTo })
    // 지도 · 오버레이 동시 렌더
    const syncOverlay = () => flushSync(tick)
    m.on('render', syncOverlay)
    m.on('load', () => {
      // 도로 방패 아이콘 숨김
      for (const l of m.getStyle().layers) if (/shield/.test(l.id)) m.removeLayer(l.id)
      const layers = m.getStyle().layers
      basemapLayers.current = layers.filter(l => l.id !== 'background').map(l => ({ id: l.id, symbol: l.type === 'symbol' }))
      for (const l of layers) if (l.type === 'symbol' && m.getLayoutProperty(l.id, 'text-field'))
        m.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']])
      const firstSymbol = layers.find(l => l.type === 'symbol')?.id
      const sat = satelliteCanvas(3)
      m.addSource('sat', { type: 'canvas', canvas: sat, coordinates: [[126, 38.2], [128, 38.2], [128, 36.8], [126, 36.8]], animate: false })
      m.addLayer({ id: 'sat', type: 'raster', source: 'sat', layout: { visibility: 'none' }, paint: { 'raster-resampling': 'linear', 'raster-fade-duration': 0 } }, firstSymbol)
      m.addSource('img', { type: 'canvas', canvas: out, coordinates: [[0, 1], [1, 1], [1, 0], [0, 0]], animate: false })
      m.addLayer({ id: 'img', type: 'raster', source: 'img', paint: { 'raster-resampling': 'nearest', 'raster-fade-duration': 0 } }, firstSymbol)
      setReady(true)
    })
    return () => { m.off('render', syncOverlay); m.remove(); map = undefined }
  }, [out])

  // 배경지도 · 라벨
  useEffect(() => {
    if (!ready || !map) return
    const { basemap, labels } = s.mapDisplay
    for (const l of basemapLayers.current) map.setLayoutProperty(l.id, 'visibility', (l.symbol ? labels : basemap === 'map') ? 'visible' : 'none')
    map.setLayoutProperty('sat', 'visibility', basemap === 'satellite' ? 'visible' : 'none')
    if (basemap === 'satellite') {
      const c = map.getCenter(), d = 0.9
      ;(map.getSource('sat') as maplibregl.CanvasSource).setCoordinates([[c.lng - d, c.lat + d * 0.75], [c.lng + d, c.lat + d * 0.75], [c.lng + d, c.lat - d * 0.75], [c.lng - d, c.lat - d * 0.75]])
    }
    if (map.getLayer('background')) map.setPaintProperty('background', 'background-color', token(basemap === 'map' ? '--map-land' : '--map-plain'))
  }, [ready, s.mapDisplay])

  // 영상 레이어
  const { aoi, parts } = mapParts(s)
  const key = aoi ? `${aoi.id}|${aoi.updatedAt}|` + parts.map(p => (p ? `${p.img.seed}|${p.analysis}|${p.mask}` : '-')).join(',') : 'none'
  const lag = useLagged(key, () => ({ aoi, rasters: parts.map(p => (p ? { R: raster(aoi!, p.img, p.analysis, p.mask), index: ANALYSIS[p.analysis].kind === 'index' } : null)) }), 300)
  const range = displayRange(s)
  const pivot = usePivot(s, layout, aoi)

  useEffect(() => {
    if (!ready || !map) return
    const src = map.getSource('img') as maplibregl.CanvasSource
    const v = lag.value
    if (!v?.aoi || !v.rasters.length) { map.setLayoutProperty('img', 'visibility', 'none'); return }
    const [w, so, e, n] = aoiExtent(v.aoi)
    const corners: [P, P, P, P] = [[w, n], [e, n], [e, so], [w, so]]
    src.setCoordinates(corners)
    map.setLayoutProperty('img', 'visibility', s.layer.visible ? 'visible' : 'none')
    map.setPaintProperty('img', 'raster-opacity', s.layer.opacity)
    const canv = v.rasters.map(r => (r ? rasterCanvas(r.R, s.layer, range, r.index) : null))
    const draw = () => {
      const pr = (ll: [number, number]): P => { const p = map!.project(ll); return [p.x, p.y] }
      composite(out, canv, v.rasters.length > 1 && pivot ? { pivot, toCanvas: screenToCanvas(pr(corners[0]), pr(corners[1]), pr(corners[3])), hover: s.hover } : undefined)
      src.play()
      requestAnimationFrame(() => requestAnimationFrame(() => src.pause()))
    }
    draw()
    if (v.rasters.length > 1) { map.on('move', draw); return () => { map?.off('move', draw) } }
  }, [ready, lag.value, s.layer, range[0], range[1], pivot?.[0], pivot?.[1], s.hover, out]) // eslint-disable-line react-hooks/exhaustive-deps

  // AOI 적용 시 이동
  const applied = appliedAoi(s)
  useEffect(() => { if (ready && applied) zoomTo(aoiBounds(applied), true) }, [ready, s.appliedAoiId, s.appliedVersion]) // eslint-disable-line react-hooks/exhaustive-deps

  // 지도 조작 (그리기 · 측정 · 선택 · 비교 조각)
  const drag = useRef<{ start: LngLat; px: P } | null>(null)
  useEffect(() => {
    if (!ready || !map) return
    const m = map
    const tool = s.tool
    const drawing = tool === 'pen' || tool === 'rect' || tool === 'polygon' || tool === 'circle'
    drawing ? m.dragPan.disable() : m.dragPan.enable()
    tool === 'measure' || tool === 'pen' ? m.doubleClickZoom.disable() : m.doubleClickZoom.enable()
    m.getCanvas().style.cursor = tool ? 'crosshair' : ''
  }, [ready, s.tool])

  useEffect(() => {
    if (!ready || !map) return
    const m = map
    const ll = (e: maplibregl.MapMouseEvent): LngLat => [e.lngLat.lng, e.lngLat.lat]
    const px = (p: LngLat): P => { const q = m.project(p); return [q.x, q.y] }
    const near = (a: P, b: P, r: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) < r

    const shapeOf = (tool: string, a: LngLat, b: LngLat): LngLat[] => {
      if (tool === 'rect') return [[a[0], b[1]], [b[0], b[1]], [b[0], a[1]], [a[0], a[1]]]
      const r = haversine(a, b)
      return circlePoly(a, r, tool === 'circle' ? 64 : 6)
    }
    const down = (e: maplibregl.MapMouseEvent) => {
      const t = get().tool
      if (t !== 'rect' && t !== 'circle' && t !== 'polygon') return
      drag.current = { start: ll(e), px: [e.point.x, e.point.y] }
    }
    const move = (e: maplibregl.MapMouseEvent) => {
      const s = get(), p = ll(e)
      if (s.tool || s.settings.coords) setCursor(p)
      if (drag.current && s.tool) set({ draft: { pts: shapeOf(s.tool, drag.current.start, p), redo: [] } })
      if (s.compare) {
        const piv = currentPivot.current, n = compareTargets(s).length
        if (piv && n > 1) { const h = sectorAt(piv, [e.point.x, e.point.y], n); if (h !== s.hover) set({ hover: h }) }
      }
    }
    const up = (e: maplibregl.MapMouseEvent) => {
      const d = drag.current, s = get()
      drag.current = null
      if (!d || !s.tool) return
      if (near(d.px, [e.point.x, e.point.y], 6)) return set({ draft: undefined })
      const end = ll(e)
      if (s.tool === 'circle') { const r = haversine(d.start, end); addAoi({ kind: 'polygon', shape: 'circle', coords: circlePoly(d.start, r), circle: { center: d.start, r } }) }
      else addAoi({ kind: 'polygon', shape: s.tool === 'rect' ? 'rect' : 'polygon', coords: shapeOf(s.tool, d.start, end) })
      set({ draft: undefined })
    }
    const click = (e: maplibregl.MapMouseEvent) => {
      const s = get(), p = ll(e), pt: P = [e.point.x, e.point.y]
      if (s.tool === 'point') return void addAoi({ kind: 'point', coords: [p] })
      if (s.tool === 'pen') {
        const pts = s.draft?.pts ?? []
        if (pts.length >= 3 && near(px(pts[0]), pt, 12)) { set({ draft: undefined }); return void addAoi({ kind: 'polygon', shape: 'polygon', coords: pts }) }
        return set({ draft: { pts: [...pts, p], redo: [] } })
      }
      if (s.tool === 'measure') {
        const pts = s.draft?.pts ?? []
        if (pts.length && near(px(pts.at(-1)!), pt, 4)) return
        return set({ draft: { pts: [...pts, p], redo: [] } })
      }
      if (s.tool) return
      if (s.compare) {
        const piv = currentPivot.current, n = compareTargets(s).length
        if (piv && n > 1) set({ detailPick: sectorAt(piv, pt, n) })
        return
      }
      if (!s.aoiBarOpen) return
      // 클릭 우선순위: 점 → 측정선 → 작은 면
      const pointHit = s.aois.find(a => a.kind === 'point' && near(px(a.coords[0]), [pt[0], pt[1] + 12], 16))
      if (pointHit) return set({ selectedAoiId: pointHit.id, selectedMeasureId: undefined })
      const mHit = s.measures.find(ms => ms.coords.some((c, i) => i > 0 && segDist(pt, px(ms.coords[i - 1]), px(c)) < 6))
      if (mHit) return set({ selectedMeasureId: mHit.id, selectedAoiId: undefined })
      const polys = s.aois.filter(a => a.kind === 'polygon' && inPolygon(p, a.coords)).sort((a, b) => area(a.coords) - area(b.coords))
      set({ selectedAoiId: polys[0]?.id, selectedMeasureId: undefined })
    }
    const dbl = () => { if (get().tool === 'measure') finishMeasure() }
    const outE = () => { setCursor(null); if (get().hover !== undefined && get().compare) set({ hover: undefined }) }
    m.on('mousedown', down); m.on('mousemove', move); m.on('mouseup', up); m.on('click', click); m.on('dblclick', dbl); m.on('mouseout', outE)
    return () => { m.off('mousedown', down); m.off('mousemove', move); m.off('mouseup', up); m.off('click', click); m.off('dblclick', dbl); m.off('mouseout', outE) }
  }, [ready])

  const currentPivot = useRef<P | undefined>(undefined)
  currentPivot.current = pivot

  // 오버레이
  // 지도 컨테이너: absolute! 필수 (maplibre CSS가 relative로 덮어써 높이 0)
  if (!ready || !map) return <div ref={el} className="absolute! inset-0" />
  const m = map
  const pr = (c: LngLat): P => { const p = m.project(c); return [p.x, p.y] }
  const path = (cs: LngLat[], close = true) => cs.map((c, i) => `${i ? 'L' : 'M'}${pr(c).join(',')}`).join('') + (close ? 'Z' : '')
  const units = s.settings.units
  const barOpen = s.aoiBarOpen && !s.panelsHidden
  const geom = (a: AOI) => (live && live.id === a.id && !live.measure ? { ...a, coords: live.coords, circle: live.circle } : a)
  const visibleAois = (barOpen ? s.aois : applied ? [applied] : []).map(geom)
  const tooSmall = (a: AOI) => { if (a.kind === 'point') return false; const [w, so, e, n] = bbox(a.coords); const p1 = pr([w, n]), p2 = pr([e, so]); return Math.abs(p2[0] - p1[0]) < 4 && Math.abs(p2[1] - p1[1]) < 4 }
  const showOutline = barOpen || s.mapDisplay.aoiOutline
  const fpImg = !s.compare && s.mapDisplay.footprint && parts[0]?.img
  const targets = s.compare ? compareTargets(s) : []

  // 핸들 끌기
  const startHandle = (e: RPE, kind: 'vertex' | 'rect' | 'circle' | 'point', idx: number, target: { id: string; coords: LngLat[]; circle?: AOI['circle']; measure?: boolean }) => {
    e.stopPropagation()
    e.preventDefault()
    const orig = target
    const onMove = (ev: PointerEvent) => {
      const r = m.getCanvas().getBoundingClientRect(), q = m.unproject([ev.clientX - r.left, ev.clientY - r.top]), p: LngLat = [q.lng, q.lat]
      let coords = orig.coords.slice(), circle = orig.circle
      if (kind === 'vertex' || kind === 'point') coords[idx] = p
      else if (kind === 'rect') {
        const opp = orig.coords[(idx + 2) % 4]
        coords = [[Math.min(p[0], opp[0]), Math.max(p[1], opp[1])], [Math.max(p[0], opp[0]), Math.max(p[1], opp[1])], [Math.max(p[0], opp[0]), Math.min(p[1], opp[1])], [Math.min(p[0], opp[0]), Math.min(p[1], opp[1])]]
      } else if (kind === 'circle' && circle) { circle = { ...circle, r: haversine(circle.center, p) }; coords = circlePoly(circle.center, circle.r) }
      setLive({ ...orig, coords, circle })
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp)
      setLive(cur => {
        if (cur) {
          if (cur.measure) set(s2 => ({ measures: s2.measures.map(ms => (ms.id === cur.id ? { ...ms, coords: cur.coords } : ms)) }))
          else { const a = get().aois.find(x => x.id === cur.id); if (a) { pushEdit(a); updateAoi(cur.id, { coords: cur.coords, circle: cur.circle }) } }
        }
        return null
      })
    }
    window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp)
  }
  const handle = (c: LngLat, onDown: (e: RPE) => void, key: string | number) => {
    const [x, y] = pr(c)
    return <rect key={key} x={x - 3.75} y={y - 3.75} width={7.5} height={7.5} className="[pointer-events:all] cursor-move fill-background stroke-foreground" strokeWidth={1.5} onPointerDown={onDown} />
  }

  const sel = s.selectedAoiId
  const labels: React.ReactNode[] = []
  const measures = s.measures.map(ms => (live?.measure && live.id === ms.id ? { ...ms, coords: live.coords } : ms))

  return (
    <>
      <div ref={el} className="absolute! inset-0" />
      <svg className="pointer-events-none absolute inset-0" width="100%" height="100%">
        {/* 촬영 범위 테두리 */}
        {fpImg && aoi && <path d={path(footprint(aoi, fpImg))} fill="none" className="stroke-border-strong" strokeWidth={1} strokeDasharray="2 3" />}
        {/* AOI */}
        {showOutline && visibleAois.filter(a => !tooSmall(a)).map(a => {
          const isApplied = a.id === s.appliedAoiId, isSel = barOpen && a.id === sel
          const strong = isApplied || isSel
          if (a.kind === 'point') {
            const [x, y] = pr(a.coords[0]), big = isSel ? 32 : 24
            if (barOpen) labels.push(<AoiLabel key={a.id} x={x} y={y - big - 16} a={a} strong={strong} sel={isSel} inUse={isApplied} />)
            return (
              <g key={a.id} className={isSel ? '[pointer-events:all] cursor-move' : 'pointer-events-none'} onPointerDown={isSel ? e => startHandle(e, 'point', 0, a) : undefined}>
                {isSel && <circle cx={x} cy={y} r={5} className="fill-background stroke-foreground" strokeWidth={1.5} />}
                <path transform={`translate(${x - big / 2},${y - big}) scale(${big / 24})`} d="M12 23s7-6.6 7-12.5A7 7 0 0 0 5 10.5C5 16.4 12 23 12 23z" className={cn('stroke-foreground', strong ? 'fill-foreground' : 'fill-background')} strokeWidth={1.5} />
                <circle cx={x} cy={y - big * 0.56} r={big * 0.11} className={strong ? 'fill-background' : 'fill-foreground'} />
              </g>
            )
          }
          if (barOpen) { const [w, , e, n] = bbox(a.coords); const p = pr([(w + e) / 2, n]); labels.push(<AoiLabel key={a.id} x={p[0]} y={p[1] - 18} a={a} strong={strong} sel={isSel} inUse={isApplied} />) }
          return (
            <g key={a.id}>
              <path d={path(a.coords)} className={cn(isSel ? 'fill-foreground/4' : 'fill-none', strong ? 'stroke-foreground' : 'stroke-border-strong')} strokeWidth={strong ? 2 : 1.5} strokeDasharray={strong ? undefined : '6 4'} />
              {isSel && !s.tool && (a.shape === 'rect' ? a.coords.map((c, i) => handle(c, e => startHandle(e, 'rect', i, a), i))
                : a.shape === 'circle' && a.circle ? handle(circlePoly(a.circle.center, a.circle.r, 4)[1], e => startHandle(e, 'circle', 0, a), 'r')
                : a.coords.map((c, i) => handle(c, e => startHandle(e, 'vertex', i, a), i)))}
            </g>
          )
        })}
        {/* 측정선 */}
        {barOpen && measures.map(ms => {
          const isSel = ms.id === s.selectedMeasureId
          ms.coords.forEach((c, i) => { if (i) labels.push(<MapLabel key={ms.id + i} at={mid(pr(ms.coords[i - 1]), pr(c))} text={fmtDistance(haversine(ms.coords[i - 1], c), units)} />) })
          const total = ms.coords.reduce((t, c, i) => (i ? t + haversine(ms.coords[i - 1], c) : 0), 0), end = pr(ms.coords.at(-1)!)
          labels.push(<MapLabel key={ms.id + 't'} at={[end[0] + 12, end[1] - 14]} text={fmtDistance(total, units)} strong left
            extra={isSel ? <Btn size="icon-s" className={delBtn} tip="Delete" onClick={() => set(s2 => ({ measures: s2.measures.filter(x => x.id !== ms.id), selectedMeasureId: undefined }))}><Trash size={14} /></Btn> : undefined} />)
          return (
            <g key={ms.id}>
              <path d={path(ms.coords, false)} fill="none" className="stroke-foreground" strokeWidth={2} />
              {ms.coords.map((c, i) => { const [x, y] = pr(c); return <circle key={i} cx={x} cy={y} r={3} className="fill-background stroke-foreground" strokeWidth={1.5} /> })}
              {isSel && ms.coords.map((c, i) => handle(c, e => startHandle(e, 'vertex', i, { ...ms, measure: true }), 'h' + i))}
            </g>
          )
        })}
        {/* 그리는 중 · 측정 중 */}
        {s.draft && <Draft s={s} cursor={cursor} pr={pr} labels={labels} />}
        {/* 비교 조각 경계 */}
        {pivot && targets.length > 1 && targets.map((_, i) => {
          const a = -Math.PI / 2 + (i / targets.length) * Math.PI * 2
          return <line key={i} x1={pivot[0]} y1={pivot[1]} x2={pivot[0] + Math.cos(a) * 5000} y2={pivot[1] + Math.sin(a) * 5000} className="stroke-background" strokeWidth={2} />
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0">
        {labels}
        {pivot && targets.length > 1 && <SectorLabels s={s} pivot={pivot} layout={layout} />}
        {pivot && targets.length > 1 && (
          <Tip text="Drag to move">
            <div onPointerDown={e => startPivot(e, layout, setPivotDrag)} style={{ left: pivot[0] - 18, top: pivot[1] - 18 }}
              className={cn('pointer-events-auto absolute flex size-9 cursor-grab items-center justify-center rounded-full border-2 border-foreground', pivotDrag ? 'bg-foreground' : 'bg-background')}>
              <span className={cn('size-1.5 rounded-full', pivotDrag ? 'bg-background' : 'bg-foreground')} />
            </div>
          </Tip>
        )}
        {lag.loading && lag.value && lag.value.rasters.length > 0 && <div className="absolute" style={{ left: layout.usable.right - 24, top: layout.usable.top + 4 }}><Spinner /></div>}
      </div>
      <ZoomScale s={s} bottom={layout.zoomBottom} />
    </>
  )
}

function segDist(p: P, a: P, b: P) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}
const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]

function MapLabel({ at, text, strong, left, extra }: { at: P; text: string; strong?: boolean; left?: boolean; extra?: React.ReactNode }) {
  return (
    <div className={mapLabel(strong, left ? '' : undefined)} style={{ left: at[0], top: at[1] }}>
      {text}{extra}
    </div>
  )
}
function AoiLabel({ x, y, a, strong, sel, inUse }: { x: number; y: number; a: AOI; strong: boolean; sel: boolean; inUse: boolean }) {
  return (
    <div className={mapLabel(strong)} style={{ left: x, top: y }}>
      {a.name}
      {sel && !inUse && (
        <Btn size="icon-s" className={delBtn} tip="Delete"
          onClick={() => set({ dialog: { kind: 'delete', aoiId: a.id } })}><Trash size={14} /></Btn>
      )}
    </div>
  )
}

function Draft({ s, cursor, pr, labels }: { s: State; cursor: LngLat | null; pr: (c: LngLat) => P; labels: React.ReactNode[] }) {
  const pts = s.draft!.pts, units = s.settings.units
  if (s.tool === 'rect' || s.tool === 'circle' || s.tool === 'polygon') {
    if (!pts.length) return null
    const d = pts.map((c, i) => `${i ? 'L' : 'M'}${pr(c).join(',')}`).join('') + 'Z'
    if (s.tool === 'circle') { const [w, , e, n] = bbox(pts); const c: LngLat = [(w + e) / 2, n]; labels.push(<MapLabel key="r" at={pr(c)} text={`r ${fmtDistance(haversine(pts[0], [(w + e) / 2, (bbox(pts)[1] + n) / 2]), units)}`} strong />) }
    return <path d={d} className="fill-foreground/4 stroke-foreground" strokeWidth={2} />
  }
  if (!pts.length) return null
  const P = pts.map(pr), cur = cursor ? pr(cursor) : null
  const solid = P.map((p, i) => `${i ? 'L' : 'M'}${p.join(',')}`).join('')
  const isMeasure = s.tool === 'measure'
  if (isMeasure) {
    pts.forEach((c, i) => { if (i) labels.push(<MapLabel key={'d' + i} at={mid(P[i - 1], P[i])} text={fmtDistance(haversine(pts[i - 1], c), units)} />) })
    if (cursor && cur) {
      const total = pts.reduce((t, c, i) => (i ? t + haversine(pts[i - 1], c) : 0), 0) + haversine(pts.at(-1)!, cursor)
      labels.push(<MapLabel key="seg" at={mid(P.at(-1)!, cur)} text={fmtDistance(haversine(pts.at(-1)!, cursor), units)} />)
      labels.push(<MapLabel key="tot" at={[cur[0] + 14, cur[1] - 14]} text={fmtDistance(total, units)} strong left />)
    }
  }
  return (
    <g>
      <path d={solid} fill="none" className="stroke-foreground" strokeWidth={2} />
      {cur && <path d={`M${P.at(-1)!.join(',')}L${cur.join(',')}${isMeasure ? '' : `L${P[0].join(',')}`}`} fill="none" className="stroke-foreground" strokeWidth={1.5} strokeDasharray="4 4" />}
      {P.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={i === 0 && !isMeasure ? 6 : 3} className="fill-background stroke-foreground" strokeWidth={1.5} />)}
    </g>
  )
}

// 구심점
function bounds(layout: Layout, hidden: boolean) {
  return hidden ? { l: 24, r: layout.W - 24, t: 24, b: layout.H - 24 } : { l: layout.usable.left + 24, r: layout.usable.right - 24, t: layout.usable.top + 24, b: layout.H - layout.rowBottom - 24 }
}
const clampP = (p: P, b: ReturnType<typeof bounds>): P => [Math.max(b.l, Math.min(b.r, p[0])), Math.max(b.t, Math.min(b.b, p[1]))]
function usePivot(s: State, layout: Layout, aoi?: AOI): P | undefined {
  if (!s.compare || !map || !aoi) return
  const b = bounds(layout, s.panelsHidden)
  if (s.pivot) return clampP(s.pivot, b)
  const [w, so, e, n] = aoi.kind === 'point' ? aoiBounds(aoi) : bbox(aoi.coords), p = map.project([(w + e) / 2, (so + n) / 2])
  // 구심점 기본 위치
  const ix = Math.min(150, (b.r - b.l) / 2), iy = Math.min(150, (b.b - b.t) / 2)
  return clampP([p.x, p.y], { l: b.l + ix, r: b.r - ix, t: b.t + iy, b: b.b - iy })
}
function startPivot(e: RPE, layout: Layout, setDrag: (v: boolean) => void) {
  e.preventDefault()
  setDrag(true)
  const onMove = (ev: PointerEvent) => set({ pivot: clampP([ev.clientX, ev.clientY], bounds(layout, get().panelsHidden)) })
  const onUp = () => { setDrag(false); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp) }
  window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp)
}

function SectorLabels({ s, pivot, layout }: { s: State; pivot: P; layout: Layout }) {
  const t = compareTargets(s), n = t.length, b0 = bounds(layout, s.panelsHidden)
  // 라벨 하한
  const b = s.panelsHidden ? b0 : { ...b0, b: Math.min(b0.b, layout.H - layout.rowBottom - 65 - 12) }
  return (
    <>
      {t.map((tg, i) => {
        const a = -Math.PI / 2 + ((i + 0.5) / n) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a)
        const im = nearest(wsImages(s, tg.sourceId), tg.date), diff = im && s.compare?.kind === 'source' ? toDay(im.date) - toDay(s.currentDate!) : 0
        const name = s.compare?.kind === 'source' ? SOURCE[tg.sourceId].name.split(' · ')[0] : ''
        const dateText = (im ? fmtShort(im.date) : 'No image') + (diff ? ' ' + fmtDiff(diff) : '')
        // 라벨 방향
        const side = Math.abs(dx) < 0.05 ? 0 : Math.sign(dx)
        const reach = (len: number) => {
          const lw = len * 6.4 + 36, rx = side ? lw : lw / 2
          // 라벨 거리
          return Math.min(
            dx > 0 ? (b.r - rx - pivot[0]) / dx : dx < 0 ? (pivot[0] - rx - b.l) / -dx : 1e9,
            dy > 0 ? (b.b - 12 - pivot[1]) / dy : dy < 0 ? (pivot[1] - 12 - b.t) / -dy : 1e9)
        }
        // 좁으면 날짜만
        const short = !!name && reach(name.length + 1 + dateText.length) < 90
        const d = Math.max(36, Math.min(n > 4 ? 150 : 120, reach(short ? dateText.length : name.length + 1 + dateText.length)))
        const hl = s.hover === i, dim = s.hover !== undefined && !hl
        return (
          <Tip key={tg.key} text={short ? name : undefined}>
            <div onMouseEnter={() => set({ hover: i })} onMouseLeave={() => set({ hover: undefined })} onClick={() => set({ detailPick: i })}
              className={cn(mapLabel(false, side > 0 ? '' : side < 0 ? '-translate-x-full' : undefined), 'pointer-events-auto cursor-pointer text-foreground', hl && 'border-[2.5px] font-bold', dim && 'opacity-60')}
              style={{ left: pivot[0] + dx * d, top: pivot[1] + dy * d, borderColor: markColor(tg.color) }}>
              <Mark color={tg.color} />
              {name && !short && <b>{name}</b>}
              {im ? <span>{fmtShort(im.date)}</span> : <span className="text-muted-foreground">No image</span>}
              {diff !== 0 && <span className="text-muted-foreground">{fmtDiff(diff)}</span>}
            </div>
          </Tip>
        )
      })}
    </>
  )
}

// 확대·축소 · 축척 · 커서 좌표
function ZoomScale({ s, bottom }: { s: State; bottom: number }) {
  const [coord, setCoord] = useState<string>('')
  useEffect(() => {
    if (!map || !s.settings.coords) return
    const f = (e: maplibregl.MapMouseEvent) => setCoord(fmtCoord([e.lngLat.lng, e.lngLat.lat]))
    const o = () => setCoord('')
    map.on('mousemove', f); map.on('mouseout', o)
    return () => { map?.off('mousemove', f); map?.off('mouseout', o) }
  }, [s.settings.coords])
  if (!map) return null
  const lat = map.getCenter().lat, mpp = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** map.getZoom())
  const imperial = s.settings.units === 'imperial', unit = imperial ? 0.3048 : 1
  const maxU = (120 * mpp) / unit
  let best = 1
  for (let e = 0; e < 9; e++) for (const k of [1, 2, 5]) { const v = k * 10 ** e; if (v <= maxU) best = v }
  if (imperial && maxU >= 5280) { best = 1; for (let e = 0; e < 6; e++) for (const k of [1, 2, 5]) { const v = k * 10 ** e; if (v * 5280 <= maxU) best = v * 5280 } }
  const w = (best * unit) / mpp
  const label = imperial ? (best >= 5280 ? `${best / 5280} mi` : `${best} ft`) : best >= 1000 ? `${best / 1000} km` : `${best} m`
  return (
    <div className="absolute z-5 flex items-end gap-3" style={{ left: OUT, bottom }}>
      <div className="flex h-[65px] w-8 flex-col overflow-hidden rounded-2xl border border-border-strong bg-background">
        <Btn size="icon" tip="Zoom in" onClick={() => map?.zoomIn()}><Plus size={16} /></Btn>
        <div className="h-px bg-divider" />
        <Btn size="icon" tip="Zoom out" onClick={() => map?.zoomOut()}><Minus size={16} /></Btn>
      </div>
      <div className="relative h-[26px]" style={{ width: w }}>
        <div className={cn('text-center text-sub-medium whitespace-nowrap', halo)}>{label}</div>
        <div className="absolute inset-x-0 bottom-0 h-1.5 border-[1.5px] border-t-0 border-foreground" />
      </div>
      {s.settings.coords && <div className={cn('min-w-[120px] text-sub text-muted-foreground', halo)}>{coord}</div>}
    </div>
  )
}
