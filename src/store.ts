// 상태 · 동작
import { useSyncExternalStore } from 'react'
import { ACCOUNTS, ANALYSIS, DEFAULT_AOIS, LANDMARKS, PLACES, SOURCE, TODAY, defaultAnalysis, unsupported, type AOI, type Kind } from './data/catalog.ts'
import { datedImages, filteredImages, nearest, aoiCenter, type Filter, type Img } from './data/mock.ts'
import { centroid, fromDay, haversine, toDay, fmtCoord, type LngLat, type Units } from './data/util.ts'

export type Screen = 'main' | 'data' | 'workspace'
export type Tool = null | 'pen' | 'rect' | 'polygon' | 'circle' | 'point' | 'measure'
export type Measure = { id: string; coords: LngLat[] }
export type Ramp = 'gray' | 'green' | 'red-green'
export type Compare =
  | { kind: 'source'; targets: { sourceId: string; color: number }[] }
  | { kind: 'time'; cursors: { date: string; color: number }[]; selected: number }

export type State = {
  screen: Screen
  aois: AOI[]; appliedAoiId?: string; appliedVersion?: string; selectedAoiId?: string
  aoiBarOpen: boolean; tool: Tool; drawLabel?: string
  measures: Measure[]; selectedMeasureId?: string
  category: Kind; filter: Filter; filterOpen: boolean; sort: 'name' | 'resolution' | 'images'
  candidates: string[]
  preview?: { sourceId: string; date: string }
  activeSourceId?: string; currentDate?: string; period?: [string, string]
  analysis: { id: string; cloudMask: boolean; shared: boolean }
  perSource: Record<string, { id: string; cloudMask: boolean }>
  layer: { visible: boolean; opacity: number; ramp: Ramp; range?: [number, number]; legend: boolean; gain: number; gamma: number }
  mapDisplay: { basemap: 'map' | 'satellite' | 'plain'; labels: boolean; aoiOutline: boolean; footprint: boolean }
  compare?: Compare; detailPick: number; hover?: number
  pivot?: [number, number]
  detailTab: 'detail' | 'results'; graphTab: 'dist' | 'time'; graphTabTouched: boolean
  accordions: { analysis: boolean; layer: boolean; map: boolean }
  panelsHidden: boolean; playing: boolean
  settings: { coords: boolean; units: Units }
  account: number
  dialog?: { kind: 'delete'; aoiId: string } | { kind: 'research'; aoiId: string } | { kind: 'settings' } | { kind: 'shortcuts' }
  aoiError?: string
  draft?: { pts: LngLat[]; redo: LngLat[] }
  editUndo: Geom[]; editRedo: Geom[]
}
type Geom = { id: string; coords: LngLat[]; circle?: AOI['circle'] }

const LS = 'stellarhub-demo'
const saved = (() => { try { return JSON.parse(localStorage.getItem(LS) || '{}') } catch { return {} } })()
const LAYER0: State['layer'] = { visible: true, opacity: 0.8, ramp: 'red-green', legend: true, gain: 1, gamma: 1 }
const MAP0: State['mapDisplay'] = { basemap: 'map', labels: true, aoiOutline: true, footprint: true }

let state: State = {
  screen: 'main',
  aois: saved.aois ?? DEFAULT_AOIS, aoiBarOpen: true, tool: null,
  measures: [], category: 'EO', filter: { indices: [] }, filterOpen: false, sort: 'name',
  candidates: [],
  analysis: { id: 'true', cloudMask: true, shared: true }, perSource: {},
  layer: LAYER0, mapDisplay: MAP0, detailPick: 0,
  detailTab: 'detail', graphTab: 'dist', graphTabTouched: false,
  accordions: { analysis: false, layer: false, map: false },
  panelsHidden: false, playing: false,
  settings: saved.settings ?? { coords: false, units: 'metric' },
  account: saved.account ?? 0,
  editUndo: [], editRedo: [],
}
const subs = new Set<() => void>()
export const get = () => state
export function set(p: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof p === 'function' ? p(state) : p) }
  localStorage.setItem(LS, JSON.stringify({ aois: state.aois, settings: state.settings, account: state.account }))
  subs.forEach(f => f())
}
export const useStore = () => useSyncExternalStore(cb => (subs.add(cb), () => subs.delete(cb)), get)

// 파생값
export const aoiById = (s: State, id?: string) => s.aois.find(a => a.id === id)
export const appliedAoi = (s: State) => aoiById(s, s.appliedAoiId)
export const selectedAoi = (s: State) => aoiById(s, s.selectedAoiId)
export const account = (s: State) => ACCOUNTS[s.account]

/** 데이터 선택용 영상 (필터 적용) */
export const listImages = (s: State, srcId: string) => {
  const a = appliedAoi(s)
  return a ? filteredImages(a, srcId, s.filter) : []
}
/** 워크스페이스 영상 */
export const wsImages = (s: State, srcId: string) => {
  const a = appliedAoi(s)
  return a ? datedImages(a, srcId) : []
}
export const periodImages = (s: State, srcId: string) => {
  const p = s.period
  return wsImages(s, srcId).filter(im => !p || (im.date >= p[0] && im.date <= p[1]))
}
/** 기간 안 가장 가까운 영상 */
export const snap = (s: State, srcId: string, date: string) => nearest(periodImages(s, srcId), date) ?? nearest(wsImages(s, srcId), date)
export const activeImage = (s: State): Img | undefined =>
  s.activeSourceId && s.currentDate ? snap(s, s.activeSourceId, s.currentDate) : undefined

/** 소스별 분석 조건 */
export function analysisFor(s: State, srcId?: string) {
  if (s.analysis.shared || s.compare || !srcId || srcId !== s.activeSourceId) return s.analysis
  return { ...s.analysis, ...(s.perSource[srcId] ?? {}) }
}
export const isIndex = (s: State) => ANALYSIS[s.analysis.id].kind === 'index'
export const displayRange = (s: State): [number, number] => s.layer.range ?? ANALYSIS[s.analysis.id].range ?? [-1, 1]

/** 결과 탭 표시 여부 */
export function hasResultsTab(s: State) {
  if (s.screen !== 'workspace' || !isIndex(s)) return false
  if (s.compare?.kind === 'source') return true
  const src = s.activeSourceId && SOURCE[s.activeSourceId]
  return !!src && !unsupported(src, ANALYSIS[s.analysis.id])
}

/** 영상 있는 후보 */
export const usableCandidates = (s: State) => s.candidates.filter(c => listImages(s, c).length > 0)

export const compareTargets = (s: State): { key: string; sourceId: string; date: string; color: number }[] => {
  const c = s.compare
  if (!c) return []
  if (c.kind === 'source') return c.targets.map(t => ({ key: t.sourceId, sourceId: t.sourceId, date: s.currentDate!, color: t.color }))
  return c.cursors.map(cu => ({ key: cu.date, sourceId: s.activeSourceId!, date: cu.date, color: cu.color }))
}
/** 비어 있는 가장 앞 색 */
export const freeColor = (used: number[]) => { let i = 0; while (used.includes(i)) i++; return i }

// 기간 기본값
export function defaultPeriod(s: State, srcId: string): [string, string] {
  const all = wsImages(s, srcId)
  const last = all.at(-1)?.date ?? TODAY, first = all[0]?.date ?? last
  let a = fromDay(toDay(last) - 364), b = last
  if (a < first) a = first
  if (s.filter.acquired) { a = a < s.filter.acquired[0] ? s.filter.acquired[0] : a; b = b > s.filter.acquired[1] ? s.filter.acquired[1] : b }
  return a <= b ? [a, b] : [first, last]
}

// AOI 자동 이름
export function autoName(s: State, coords: LngLat[], kind: 'polygon' | 'point', exceptId?: string) {
  const c = kind === 'point' ? coords[0] : centroid(coords)
  let name: string
  if (kind === 'point') {
    const lm = LANDMARKS.map(([n, lat, lng]) => ({ n, d: haversine(c, [lng, lat]) })).sort((a, b) => a.d - b.d)[0]
    name = lm && lm.d < 2000 ? lm.n : fmtCoord(c, 2)
  } else {
    const hit = PLACES.filter(p => c[0] >= p.bbox[0] && c[0] <= p.bbox[2] && c[1] >= p.bbox[1] && c[1] <= p.bbox[3])
      .sort((a, b) => (a.bbox[2] - a.bbox[0]) - (b.bbox[2] - b.bbox[0]))[0]
    name = hit ? hit.name : fmtCoord(c, 2)
  }
  const taken = new Set(s.aois.filter(a => a.id !== exceptId).map(a => a.name))
  if (!taken.has(name)) return name
  let i = 2
  while (taken.has(`${name} ${i}`)) i++
  return `${name} ${i}`
}

// 동작
let seq = Date.now()
export const uid = (p: string) => `${p}-${(seq++).toString(36)}`

export function addAoi(a: Omit<AOI, 'id' | 'updatedAt' | 'name'> & { name?: string }) {
  const s = get()
  const aoi: AOI = { ...a, id: uid('aoi'), name: a.name ?? autoName(s, a.coords, a.kind), updatedAt: new Date().toISOString() }
  set({ aois: [aoi, ...s.aois], selectedAoiId: aoi.id, selectedMeasureId: undefined, tool: null, drawLabel: undefined })
  return aoi
}
export function updateAoi(id: string, p: Partial<AOI>) {
  set(s => ({ aois: s.aois.map(a => (a.id === id ? { ...a, ...p, updatedAt: new Date().toISOString() } : a)) }))
}

/** 이 영역 검색 */
export function applyAoi(id: string) {
  const s = get(), a = aoiById(s, id)!, sameAoi = id === s.appliedAoiId
  set({ appliedAoiId: id, appliedVersion: a.updatedAt, aoiBarOpen: false, tool: null, drawLabel: undefined, measures: [], selectedMeasureId: undefined, preview: undefined })
  if (!sameAoi) {
    stopPlay()
    set({ screen: 'data', candidates: [], compare: undefined, hover: undefined, activeSourceId: undefined, currentDate: undefined, period: undefined, filterOpen: false, panelsHidden: false, dialog: undefined })
  }
  else if (s.screen === 'main') set({ screen: 'data', panelsHidden: false })
}

/** 이 영역 검색 (필요하면 확인) */
export function requestApplyAoi(id: string) {
  const s = get()
  if (s.screen === 'workspace' && id !== s.appliedAoiId) set({ dialog: { kind: 'research', aoiId: id } })
  else applyAoi(id)
}

export function openWorkspace() {
  const s = get(), usable = usableCandidates(s)
  if (!usable.length) return
  let act = usable[0], date = wsImages(s, act).at(-1)!.date
  if (s.preview && usable.includes(s.preview.sourceId)) { act = s.preview.sourceId; date = s.preview.date }
  const kind = SOURCE[act].kind
  set({
    screen: 'workspace', activeSourceId: act, currentDate: date, preview: undefined, filterOpen: false, panelsHidden: false,
    analysis: { ...s.analysis, id: defaultAnalysis(kind) }, perSource: {}, detailTab: 'detail', compare: undefined, detailPick: 0, playing: false,
    layer: { ...s.layer, range: undefined }, tool: null, aoiBarOpen: false,
  })
  const p = defaultPeriod(get(), act)
  set({ period: p, currentDate: nearest(periodImages({ ...get(), period: p }, act), date)?.date ?? date })
}

export function goBack() {
  const s = get()
  stopPlay()
  if (s.screen === 'workspace') set({ screen: 'data', compare: undefined, panelsHidden: false, aoiBarOpen: false, tool: null })
  else if (s.screen === 'data') set({ screen: 'main', preview: undefined, filterOpen: false, panelsHidden: false, aoiBarOpen: true })
}

export function setActiveSource(id: string) {
  const s = get()
  if (s.compare) return
  const im = nearest(periodImages(s, id), s.currentDate ?? TODAY) ?? nearest(wsImages(s, id), s.currentDate ?? TODAY)
  const patch: Partial<State> = { activeSourceId: id, currentDate: im?.date }
  if (!s.analysis.shared) {
    // 소스별 조건 저장 · 복원
    const per = { ...s.perSource, [s.activeSourceId!]: { id: s.analysis.id, cloudMask: s.analysis.cloudMask } }
    const next = per[id] ?? { id: s.analysis.id, cloudMask: s.analysis.cloudMask }
    patch.perSource = per
    patch.analysis = { ...s.analysis, ...next }
  }
  set(patch)
}

export function removeCandidate(id: string) {
  const s = get(), i = s.candidates.indexOf(id), rest = s.candidates.filter(c => c !== id)
  const patch: Partial<State> = { candidates: rest }
  if (s.screen === 'workspace') {
    if (!usableCandidates({ ...s, candidates: rest }).length) return set({ ...patch, screen: 'data', compare: undefined })
    if (s.activeSourceId === id) {
      const next = rest[i] ?? rest[i - 1]
      set(patch)
      return setActiveSource(next)
    }
  }
  set(patch)
}
export const toggleCandidate = (id: string) =>
  get().candidates.includes(id) ? removeCandidate(id) : set(s => ({ candidates: [...s.candidates, id] }))

export function setAnalysis(id: string) {
  const s = get(), wasIndex = isIndex(s), toIndex = ANALYSIS[id].kind === 'index'
  const patch: Partial<State> = { analysis: { ...s.analysis, id }, layer: { ...s.layer, range: undefined } }
  // 첫 지수 선택 → 결과 탭
  if (toIndex && !wasIndex) patch.detailTab = 'results'
  set(patch)
}

// 비교
export function startSourceCompare() {
  const s = get()
  stopPlay()
  set({ compare: { kind: 'source', targets: [{ sourceId: s.activeSourceId!, color: 0 }] }, detailPick: 0, pivot: undefined, analysis: { ...s.analysis, shared: true }, graphTab: 'time' })
}
export function toggleCompareTarget(id: string) {
  const c = get().compare
  if (c?.kind !== 'source') return
  const has = c.targets.find(t => t.sourceId === id)
  const targets = has ? c.targets.filter(t => t.sourceId !== id) : [...c.targets, { sourceId: id, color: freeColor(c.targets.map(t => t.color)) }].sort((a, b) => a.color - b.color)
  if (!targets.length) return
  set(s => ({ compare: { ...c, targets }, detailPick: Math.min(s.detailPick, targets.length - 1) }))
}
export function startTimeCompare() {
  const s = get(), act = s.activeSourceId!
  stopPlay()
  const list = periodImages(s, act), i = list.findIndex(im => im.date === s.currentDate)
  const prev = list[i - 1] ?? list[i + 1]
  if (!prev) return
  set({ compare: { kind: 'time', cursors: [{ date: s.currentDate!, color: 0 }, { date: prev.date, color: 1 }], selected: 1 }, detailPick: 0, pivot: undefined, analysis: { ...s.analysis, shared: true }, graphTab: 'dist' })
}
export function addTimeCursor() {
  const s = get(), c = s.compare
  if (c?.kind !== 'time') return
  const list = periodImages(s, s.activeSourceId!), used = new Set(c.cursors.map(x => x.date))
  const sel = c.cursors[c.selected].date
  let i = list.findIndex(im => im.date === sel) - 1
  while (i >= 0 && used.has(list[i].date)) i--
  if (i < 0) { i = list.length - 1; while (i >= 0 && used.has(list[i].date)) i-- }
  if (i < 0) return
  const cursors = [...c.cursors, { date: list[i].date, color: freeColor(c.cursors.map(x => x.color)) }]
  set({ compare: { ...c, cursors, selected: cursors.length - 1 } })
}
export function removeTimeCursor(idx: number) {
  const s = get(), c = s.compare
  if (c?.kind !== 'time') return
  const cursors = c.cursors.filter((_, i) => i !== idx)
  if (cursors.length === 1) return set({ compare: undefined, currentDate: cursors[0].date, hover: undefined })
  set({ compare: { ...c, cursors, selected: Math.min(c.selected, cursors.length - 1) }, detailPick: Math.min(s.detailPick, cursors.length - 1) })
}
/** 시점 비교 커서 이동 */
export function moveTimeCursor(idx: number, date: string, dir = 1) {
  const s = get(), c = s.compare
  if (c?.kind !== 'time') return
  const list = periodImages(s, s.activeSourceId!)
  const others = new Set(c.cursors.filter((_, i) => i !== idx).map(x => x.date))
  let i = list.findIndex(im => im.date === (nearest(list, date)?.date))
  while (i >= 0 && i < list.length && others.has(list[i].date)) i += dir
  if (i < 0 || i >= list.length) return
  set({ compare: { ...c, cursors: c.cursors.map((x, j) => (j === idx ? { ...x, date: list[i].date } : x)), selected: idx } })
}
export function endCompare() {
  const s = get(), c = s.compare
  if (!c) return
  if (c.kind === 'source') {
    const t = c.targets[s.detailPick] ?? c.targets[0]
    set({ compare: undefined, hover: undefined })
    if (t.sourceId !== s.activeSourceId) setActiveSource(t.sourceId)
    else set({ currentDate: snap(get(), t.sourceId, s.currentDate!)?.date })
  } else set({ compare: undefined, hover: undefined, currentDate: c.cursors[c.selected].date })
}

// 시간 이동
export function step(dir: 1 | -1) {
  const s = get(), c = s.compare
  if (!s.activeSourceId) return
  const list = periodImages(s, s.activeSourceId)
  if (c?.kind === 'time') {
    const cur = c.cursors[c.selected].date, i = list.findIndex(im => im.date === cur)
    const to = list[i + dir]
    if (to) moveTimeCursor(c.selected, to.date, dir)
    return
  }
  if (c?.kind === 'source') {
    // 공통 커서
    const dates = [...new Set(c.targets.flatMap(t => periodImages(s, t.sourceId).map(im => im.date)))].sort()
    const to = dir > 0 ? dates.find(d => d > s.currentDate!) : dates.filter(d => d < s.currentDate!).at(-1)
    if (to) set({ currentDate: to })
    else if (dir === 1) stopPlay()
    return
  }
  const i = list.findIndex(im => im.date === s.currentDate), to = list[i + dir]
  if (to) set({ currentDate: to.date })
  else if (dir === 1) stopPlay()
}
let timer: number | undefined
export function togglePlay() {
  const s = get()
  if (s.compare?.kind === 'time') return
  if (s.playing) return stopPlay()
  const list = periodImages(s, s.activeSourceId!)
  if (list.at(-1)?.date === s.currentDate) set({ currentDate: list[0]?.date })
  set({ playing: true })
  timer = window.setInterval(() => step(1), 700)
}
export function stopPlay() { clearInterval(timer); if (get().playing) set({ playing: false }) }

export function setPeriod(p: [string, string]) {
  const s = get(), patch: Partial<State> = { period: p }
  const ns = { ...s, period: p }
  if (s.activeSourceId) patch.currentDate = snap(ns, s.activeSourceId, s.currentDate ?? p[1])?.date
  if (s.compare?.kind === 'time') {
    const list = periodImages(ns, s.activeSourceId!), used = new Set<string>()
    const cursors = s.compare.cursors.map(cu => {
      let d = nearest(list, cu.date)?.date ?? cu.date, i = list.findIndex(im => im.date === d)
      while (used.has(d) && i < list.length - 1) d = list[++i].date
      used.add(d)
      return { ...cu, date: d }
    })
    patch.compare = { ...s.compare, cursors }
  }
  set(patch)
}

export function deleteAoi(id: string) {
  set(s => ({ aois: s.aois.filter(a => a.id !== id), selectedAoiId: s.selectedAoiId === id ? undefined : s.selectedAoiId, dialog: undefined }))
}
export function closeAoiBar() {
  set({ aoiBarOpen: false, tool: null, drawLabel: undefined, measures: [], selectedMeasureId: undefined, selectedAoiId: undefined, aoiError: undefined })
}
export function selectAoi(id?: string) {
  set({ selectedAoiId: id, selectedMeasureId: undefined, aoiBarOpen: true })
}

export const pointCenter = (a: AOI) => aoiCenter(a)

// 실행 취소 · 다시 실행
export function undo() {
  const s = get()
  if (s.draft) {
    if (!s.draft.pts.length) return
    return set({ draft: { pts: s.draft.pts.slice(0, -1), redo: [...s.draft.redo, s.draft.pts.at(-1)!] } })
  }
  const g = s.editUndo.at(-1), a = g && aoiById(s, g.id)
  if (!g || !a) return
  updateAoi(g.id, { coords: g.coords, circle: g.circle })
  set({ editUndo: s.editUndo.slice(0, -1), editRedo: [...s.editRedo, { id: a.id, coords: a.coords, circle: a.circle }] })
}
export function redo() {
  const s = get()
  if (s.draft) {
    if (!s.draft.redo.length) return
    return set({ draft: { pts: [...s.draft.pts, s.draft.redo.at(-1)!], redo: s.draft.redo.slice(0, -1) } })
  }
  const g = s.editRedo.at(-1), a = g && aoiById(s, g.id)
  if (!g || !a) return
  updateAoi(g.id, { coords: g.coords, circle: g.circle })
  set({ editRedo: s.editRedo.slice(0, -1), editUndo: [...s.editUndo, { id: a.id, coords: a.coords, circle: a.circle }] })
}
export function pushEdit(a: AOI) {
  set(s => ({ editUndo: [...s.editUndo.slice(-30), { id: a.id, coords: a.coords, circle: a.circle }], editRedo: [] }))
}
export function setTool(t: Tool, label?: string) {
  set({ tool: t, drawLabel: label, draft: t === 'pen' || t === 'measure' ? { pts: [], redo: [] } : undefined, selectedMeasureId: undefined, aoiError: undefined })
}
/** 측정 끝내기 */
export function finishMeasure() {
  const s = get(), pts = s.draft?.pts ?? []
  set({ tool: null, draft: undefined, measures: pts.length >= 2 ? [...s.measures, { id: uid('m'), coords: pts }] : s.measures })
}
