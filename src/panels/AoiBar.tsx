// 하단 지도 도구 바
import { Check, ChevronDown, Circle, Ellipsis, FileUp, Hexagon, LocateFixed, MapPin, PenTool, Pentagon, Redo2, Ruler, Scan, Search, Square, Undo2, Upload, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import type { AOI } from '../data/catalog'
import { aoiArea } from '../data/mock'
import { area, fmtArea, fmtCoord, fmtDistance, haversine, type LngLat } from '../data/util'
import type { Layout } from '../layout'
import { aoiBounds, map, mapLabel, zoomTo } from '../map/MapView'
import { addAoi, closeAoiBar, get, redo, requestApplyAoi, selectedAoi, set, setTool, undo, useStore, type Tool } from '../store'
import { Btn, Capsule, Card, CardBody, MOD, MenuGroup, MenuSep, VSep, field, useDismiss } from '../ui'

const DRAW: { tool: Tool | 'view'; label: string; tip: string; icon: ReactNode }[] = [
  { tool: 'pen', label: 'Pen', tip: 'Click to place points', icon: <PenTool size={16} /> },
  { tool: 'rect', label: 'Rectangle', tip: 'Drag to draw', icon: <Square size={16} /> },
  { tool: 'polygon', label: 'Polygon', tip: 'Drag to draw a regular polygon', icon: <Hexagon size={16} /> },
  { tool: 'circle', label: 'Circle', tip: 'Drag to draw', icon: <Circle size={16} /> },
  { tool: 'point', label: 'Point', tip: 'Click to place a point', icon: <MapPin size={16} /> },
  { tool: 'view', label: 'Use current view', tip: 'Set the visible map area as AOI', icon: <Scan size={16} /> },
]

type MenuId = 'list' | 'more' | 'draw' | 'import'
/** 메뉴 열림 상태 */
function useMenu() {
  const [open, setOpen] = useState<MenuId | null>(null)
  const close = () => setOpen(null)
  const bind = (id: MenuId) => ({ open: open === id, onOpenChange: (o: boolean) => setOpen(o ? id : null) })
  return { open, close, bind }
}
/** 위로 여는 메뉴 */
const MenuAbove = ({ align, className, children }: { align: 'start' | 'end'; className?: string; children: ReactNode }) => (
  <PopoverContent side="top" align={align} alignOffset={-6} sideOffset={14} className={className}>{children}</PopoverContent>
)

export function AoiBar({ layout, stacked }: { layout: Layout; stacked: boolean }) {
  const s = useStore()
  const sel = selectedAoi(s)
  const m = useMenu()
  const [renaming, setRenaming] = useState(false)
  const [wkt, setWkt] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const units = s.settings.units
  useEffect(() => { if (!s.aoiError) return; const t = setTimeout(() => set({ aoiError: undefined }), 4000); return () => clearTimeout(t) }, [s.aoiError])
  useEffect(() => setRenaming(false), [s.selectedAoiId])

  const drawing = s.tool && s.tool !== 'point'
  const drawTool = DRAW.find(d => d.tool === s.tool && s.tool !== 'measure')
  const showSearch = sel && !s.tool && !(sel.id === s.appliedAoiId && sel.updatedAt === s.appliedVersion)
  const pts = s.draft?.pts ?? []
  const liveText = s.tool === 'measure' ? fmtDistance(pts.reduce((t, c, i) => (i ? t + haversine(pts[i - 1], c) : 0), 0), units) : fmtArea(area(pts), units)
  const bottom = layout.rowBottom + (stacked ? 44 + 12 : 0)
  // 좁으면 아이콘만
  const iconOnly = layout.barRight - layout.barLeft < 900

  const pickDraw = (d: (typeof DRAW)[number]) => {
    m.close()
    if (d.tool === 'view') {
      const u = layout.usable, a = map!.unproject([u.left, u.top]), b = map!.unproject([u.right, u.bottom])
      return void addAoi({ kind: 'polygon', shape: 'rect', coords: [[a.lng, a.lat], [b.lng, a.lat], [b.lng, b.lat], [a.lng, b.lat]] })
    }
    setTool(d.tool as Tool, d.label)
    set({ selectedAoiId: undefined })
  }

  return (
    <div className="pointer-events-none absolute z-10 flex justify-center" style={{ left: layout.barLeft, right: layout.W - layout.barRight, bottom }}>
      <div className="pointer-events-auto relative flex items-center gap-3">
        {s.aoiError && <div className={cn(mapLabel(true), 'top-[-34px] left-1/2 translate-y-0')}>{s.aoiError}</div>}
        {wkt && <WktCard onClose={() => setWkt(false)} />}

        {/* AOI 선택 · 정보 */}
        <Capsule>
          {sel && renaming ? (
            <input autoFocus className={cn(field(), 'w-[180px]')} defaultValue={sel.name} aria-label="Rename"
              onKeyDown={e => {
                if (e.key === 'Enter') { const v = e.currentTarget.value.trim(); if (v) set(st => ({ aois: st.aois.map(a => (a.id === sel.id ? { ...a, name: v } : a)) })); setRenaming(false) }
                if (e.key === 'Escape') { e.stopPropagation(); setRenaming(false) }
              }} onBlur={() => setRenaming(false)} />
          ) : (
            <Popover {...m.bind('list')}>
              <PopoverTrigger asChild>
                <Btn size="m" on={m.open === 'list'} className={cn('max-w-[220px]', sel && 'font-bold')}>
                  {sel?.kind === 'point' && <MapPin size={16} />}
                  <span className="min-w-0 truncate">{sel ? sel.name : 'Select AOI'}</span><ChevronDown size={14} className="text-muted-foreground" />
                </Btn>
              </PopoverTrigger>
              <MenuAbove align="start" className="w-[300px] max-h-[min(360px,calc(var(--radix-popover-content-available-height)-16px))]">
                <AoiList onPick={a => { m.close(); set({ selectedAoiId: a.id, selectedMeasureId: undefined, tool: null, draft: undefined }); zoomTo(aoiBounds(a)) }} />
              </MenuAbove>
            </Popover>
          )}
          {sel && (
            <>
              <VSep />
              <span className="px-1.5 text-sub whitespace-nowrap text-muted-foreground">{sel.kind === 'point' ? fmtCoord(sel.coords[0]) : sel.shape === 'circle' && sel.circle ? `r ${fmtDistance(sel.circle.r, units)}` : fmtArea(aoiArea(sel), units)}</span>
              <Btn size="icon" tip="Zoom to AOI" onClick={() => zoomTo(aoiBounds(sel))}><LocateFixed size={16} /></Btn>
              <Popover {...m.bind('more')}>
                <PopoverTrigger asChild><Btn size="icon" tip="More" on={m.open === 'more'}><Ellipsis size={16} /></Btn></PopoverTrigger>
                <MenuAbove align="end"><MoreMenu aoi={sel} onRename={() => { m.close(); setRenaming(true) }} onClose={m.close} /></MenuAbove>
              </Popover>
            </>
          )}
        </Capsule>

        {/* 도구 */}
        <Capsule>
          <Popover {...m.bind('draw')}>
            <PopoverTrigger asChild>
              <Btn size="m" on={!!drawTool || m.open === 'draw'}>
                {drawTool?.icon ?? <PenTool size={16} />}{drawTool?.label ?? 'Draw'}<ChevronDown size={14} className="text-muted-foreground" />
              </Btn>
            </PopoverTrigger>
            <MenuAbove align="start">
              {DRAW.map((d, i) => (
                <div key={d.label}>
                  {i === 5 && <MenuSep />}
                  <Btn variant="menu" on={s.tool === d.tool} tip={d.tip} onClick={() => pickDraw(d)}>{d.icon}{d.label}</Btn>
                </div>
              ))}
            </MenuAbove>
          </Popover>
          <VSep />
          <Btn size="m" on={s.tool === 'measure'} tip="Measure" kbd="Esc to finish" onClick={() => (s.tool === 'measure' ? setTool(null) : (setTool('measure'), set({ selectedAoiId: undefined })))}><Ruler size={16} />{!iconOnly && 'Measure'}</Btn>
          <Popover {...m.bind('import')}>
            <PopoverTrigger asChild><Btn size="m" on={m.open === 'import'} tip={iconOnly ? 'Import' : undefined}><Upload size={16} />{!iconOnly && 'Import'}</Btn></PopoverTrigger>
            <MenuAbove align="end">
              <Btn variant="menu" onClick={() => { m.close(); file.current?.click() }}><FileUp size={16} />From file</Btn>
              <Btn variant="menu" onClick={() => { m.close(); setWkt(true) }}><Pentagon size={16} />Enter coordinates or WKT</Btn>
            </MenuAbove>
          </Popover>
          <input ref={file} type="file" accept=".geojson,.json,application/geo+json" hidden onChange={e => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = '' }} />
        </Capsule>

        {/* 그리는 중 */}
        {drawing && (
          <Capsule>
            <Btn size="icon" tip="Undo" kbd={`${MOD}Z`} disabled={!pts.length} onClick={undo}><Undo2 size={16} /></Btn>
            <Btn size="icon" tip="Redo" kbd={`${MOD}⇧Z`} disabled={!s.draft?.redo.length} onClick={redo}><Redo2 size={16} /></Btn>
            <VSep />
            <span className="min-w-16 pr-2.5 pl-1.5 text-sub text-muted-foreground">{liveText}</span>
          </Capsule>
        )}

        {showSearch && (
          <Btn size="l" variant="primary" onClick={() => requestApplyAoi(sel.id)}><Search size={18} />{sel.kind === 'point' ? 'Search this point' : 'Search this area'}</Btn>
        )}
        <Btn variant="circle" tip="Close tools" onClick={closeAoiBar}><X size={18} /></Btn>
      </div>
    </div>
  )
}

function AoiList({ onPick }: { onPick: (a: AOI) => void }) {
  const s = useStore()
  const list = [...s.aois].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  return (
    <>
      <MenuGroup>Saved AOIs</MenuGroup>
      {list.map(a => (
        <Btn key={a.id} variant="menu" on={a.id === s.selectedAoiId} onClick={() => onPick(a)}>
          <span className="w-3.5 shrink-0">{a.id === s.appliedAoiId && <Check size={14} />}</span>
          <span className="min-w-0 flex-1 truncate text-left">{a.name}</span>
          <span className="flex items-center gap-0.5 text-sub text-muted-foreground">{a.kind === 'point' ? <><MapPin size={12} />{fmtCoord(a.coords[0], 2)}</> : fmtArea(aoiArea(a), s.settings.units)}{a.id === s.appliedAoiId && ' · Active'}</span>
        </Btn>
      ))}
    </>
  )
}

function MoreMenu({ aoi, onRename, onClose }: { aoi: AOI; onRename: () => void; onClose: () => void }) {
  const s = useStore()
  const inUse = aoi.id === s.appliedAoiId
  return (
    <>
      <Btn variant="menu" onClick={onRename}>Rename</Btn>
      <Btn variant="menu" onClick={() => { onClose(); duplicate(aoi) }}>Duplicate</Btn>
      <Btn variant="menu" onClick={() => { onClose(); exportAoi(aoi) }}>Export</Btn>
      <MenuSep />
      <Btn variant="menu" disabled={inUse} tip={inUse ? 'In use' : undefined} onClick={() => { onClose(); set({ dialog: { kind: 'delete', aoiId: aoi.id } }) }}>Delete</Btn>
    </>
  )
}

function duplicate(a: AOI) {
  const taken = new Set(get().aois.map(x => x.name))
  let i = 2
  while (taken.has(`${a.name} ${i}`)) i++
  addAoi({ kind: a.kind, shape: a.shape, coords: a.coords, circle: a.circle, cover: a.cover, name: `${a.name} ${i}` })
}
function exportAoi(a: AOI) {
  const geometry = a.kind === 'point' ? { type: 'Point', coordinates: a.coords[0] } : { type: 'Polygon', coordinates: [[...a.coords, a.coords[0]]] }
  const blob = new Blob([JSON.stringify({ type: 'Feature', properties: { name: a.name }, geometry }, null, 2)], { type: 'application/geo+json' })
  const el = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${a.name}.geojson` })
  el.click()
  URL.revokeObjectURL(el.href)
}

// 불러오기 (GeoJSON · WKT)
type Geo = { type: string; coordinates?: unknown; geometries?: Geo[] }
const ringOk = (r: unknown): r is LngLat[] => Array.isArray(r) && r.length >= 4 && r.every(p => Array.isArray(p) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90)
function toShapes(g: Geo, name?: string): { kind: 'polygon' | 'point'; coords: LngLat[]; name?: string }[] {
  if (g.type === 'Point') {
    const c = g.coordinates as LngLat
    if (!Array.isArray(c) || Math.abs(c[0]) > 180 || Math.abs(c[1]) > 90) throw new Error('Coordinates must be WGS 84 (longitude, latitude).')
    return [{ kind: 'point', coords: [[c[0], c[1]]], name }]
  }
  if (g.type === 'Polygon') {
    const r = (g.coordinates as unknown[])?.[0]
    if (!ringOk(r)) throw new Error('Coordinates must be WGS 84 (longitude, latitude).')
    return [{ kind: 'polygon', coords: r.slice(0, -1).map(p => [p[0], p[1]]), name }]
  }
  if (g.type === 'MultiPolygon') return (g.coordinates as unknown[]).flatMap(c => toShapes({ type: 'Polygon', coordinates: c }, name))
  if (g.type === 'GeometryCollection') return g.geometries!.flatMap(x => toShapes(x, name))
  throw new Error(`${g.type} isn't supported. Use Polygon or Point.`)
}
function addShapes(shapes: ReturnType<typeof toShapes>) {
  if (!shapes.length) throw new Error('No shapes found.')
  shapes.forEach(sh => addAoi({ kind: sh.kind, shape: 'polygon', coords: sh.coords, name: sh.name }))
  const last = get().aois[0]
  zoomTo(aoiBounds(last))
}
async function importFile(f: File) {
  try {
    if (!/\.(geo)?json$/i.test(f.name)) throw new Error('Only GeoJSON is supported.')
    const j = JSON.parse(await f.text())
    const feats: { geometry: Geo; properties?: { name?: string } }[] = j.type === 'FeatureCollection' ? j.features : j.type === 'Feature' ? [j] : [{ geometry: j }]
    addShapes(feats.flatMap(ft => toShapes(ft.geometry, ft.properties?.name)))
  } catch (e) {
    set({ aoiError: `Couldn't read this file. ${e instanceof SyntaxError ? 'Invalid JSON.' : (e as Error).message}` })
  }
}
export function parseCoordsOrWkt(text: string): ReturnType<typeof toShapes> {
  const t = text.trim()
  const ll = t.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/)
  if (ll) {
    const lat = +ll[1], lng = +ll[2]
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error('Latitude must be within ±90 and longitude within ±180.')
    return [{ kind: 'point', coords: [[lng, lat]] }]
  }
  const pt = t.match(/^POINT\s*\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)$/i)
  if (pt) return toShapes({ type: 'Point', coordinates: [+pt[1], +pt[2]] })
  const pg = t.match(/^POLYGON\s*\(\s*\((.+)\)\s*\)$/i)
  if (pg) return toShapes({ type: 'Polygon', coordinates: [pg[1].split(',').map(p => p.trim().split(/\s+/).map(Number))] })
  throw new Error('Use "lat, lng", POINT(…) or POLYGON((…)).')
}

function WktCard({ onClose }: { onClose: () => void }) {
  const [v, setV] = useState('')
  const [err, setErr] = useState<string>()
  const ref = useDismiss(true, onClose)
  const add = () => {
    try { addShapes(parseCoordsOrWkt(v)); onClose() } catch (e) { setErr((e as Error).message) }
  }
  return (
    <Card ref={ref} className="inset-x-0 bottom-14 z-30 mx-auto w-80">
      <CardBody>
        <textarea autoFocus className={cn(field(!!err), 'h-20 resize-none p-2')} aria-label="Coordinates or WKT"
          placeholder="37.5443, 127.0374  or  POLYGON((…))" value={v} onChange={e => { setV(e.target.value); setErr(undefined) }}
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) add() }} />
        {err && <span className="-mt-1.5 text-sub">{err}</span>}
        <div className="flex items-center justify-end"><Btn size="m" variant="primary" disabled={!v.trim()} onClick={add}>Add</Btn></div>
      </CardBody>
    </Card>
  )
}
