// 우측 열
import { Check, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { ANALYSES, ANALYSIS, SOURCE, unsupported } from '../data/catalog'
import { coverage, datedImages, hasQA, nearest, raster, type Img } from '../data/mock'
import { fmtDate } from '../data/util'
import { OUT, RIGHT_W, type Layout } from '../layout'
import { rampCss, rasterCanvas } from '../map/render'
import {
  activeImage, analysisFor, appliedAoi, compareTargets, displayRange, hasResultsTab, isIndex, set, setAnalysis, useStore, wsImages, type Ramp, type State,
} from '../store'
import { Btn, Card, CardBody, CardHead, Divider, Mark, MenuGroup, Segmented, Slider, Tip, Toggle, field } from '../ui'
import { Results } from './Results'

export function RightColumn({ layout }: { layout: Layout }) {
  const s = useStore()
  const ws = s.screen === 'workspace'
  return (
    <div className="absolute z-5 flex flex-col gap-3" style={{ left: layout.rightX, top: OUT, width: RIGHT_W, maxHeight: layout.rightBottom - OUT }}>
      <TabCard maxHeight={ws ? Math.max(160, layout.rightBottom - OUT - 174) : layout.rightBottom - OUT} />
      {ws && <div className="scroll flex min-h-0 flex-col gap-3">
        <AnalysisCard />
        <LayerCard />
        <MapCard />
      </div>}
    </div>
  )
}

/** 상세정보 대상 영상 */
function detailImage(s: State): { img?: Img; label?: string } {
  const aoi = appliedAoi(s)
  if (!aoi) return {}
  if (s.screen === 'data' && s.preview) return { img: datedImages(aoi, s.preview.sourceId).find(i => i.date === s.preview!.date) }
  if (s.compare) {
    const t = compareTargets(s)[s.detailPick] ?? compareTargets(s)[0]
    return { img: t && nearest(wsImages(s, t.sourceId), t.date) }
  }
  return { img: activeImage(s) }
}

function TabCard({ maxHeight }: { maxHeight: number }) {
  const s = useStore()
  const results = hasResultsTab(s)
  const tab = results ? s.detailTab : 'detail'
  return (
    <Card className="relative min-h-40 flex-none" style={{ maxHeight }}>
      <CardHead className="gap-4">
        {(results ? (['detail', 'results'] as const) : (['detail'] as const)).map(t => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => set({ detailTab: t })}
            className={cn('h-11 border-b-2 pt-0.5 text-title', tab === t ? 'border-foreground' : 'border-transparent font-normal text-muted-foreground')}>
            {t === 'detail' ? 'Details' : 'Results'}
          </button>
        ))}
      </CardHead>
      <CardBody sep className="scroll">
        {tab === 'detail' ? <Details /> : <Results />}
      </CardBody>
    </Card>
  )
}

const utm = (lng: number, lat: number) => `WGS 84 / UTM ${Math.floor((lng + 180) / 6) + 1}${lat >= 0 ? 'N' : 'S'}`

function Details() {
  const s = useStore()
  const { img } = detailImage(s)
  const aoi = appliedAoi(s)
  const targets = s.compare ? compareTargets(s) : []
  return (
    <>
      {targets.length > 0 && (
        <div className="hide-scroll -mt-1 flex items-center gap-1.5 overflow-x-auto">
          {targets.map((t, i) => (
            <button key={t.key} type="button" aria-label={`Target ${i + 1}`} onClick={() => set({ detailPick: i })} onMouseEnter={() => set({ hover: i })} onMouseLeave={() => set({ hover: undefined })}
              className={cn('inline-flex size-6 shrink-0 items-center justify-center rounded-full border-[1.5px]', s.detailPick === i ? 'border-foreground bg-muted' : 'border-transparent')}>
              <Mark color={t.color} />
            </button>
          ))}
        </div>
      )}
      {!img || !aoi ? <span className="text-sub text-muted-foreground">No image selected</span> : <ImageDetail img={img} />}
    </>
  )
}

function ImageDetail({ img }: { img: Img }) {
  const s = useStore()
  const aoi = appliedAoi(s)!, src = SOURCE[img.source]
  const [lng, lat] = aoi.coords[0]
  const f = (label: string, value: ReactNode) => (
    <div className="flex min-w-0 flex-col"><span className="text-sub text-muted-foreground">{label}</span>
      <Tip text={typeof value === 'string' && value.length > 22 ? value : undefined}><span className="truncate text-strong">{value ?? <span className="text-sub text-muted-foreground">No data</span>}</span></Tip></div>
  )
  return (
    <>
      <span className="-mt-1 text-sub text-muted-foreground">{src.name.split(' · ')[0]} · {fmtDate(img.date)}</span>
      <div className="flex items-center gap-3">
        <ImgThumb img={img} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sub text-muted-foreground">Image ID</span><Tip text={img.id}><span className="truncate text-strong">{img.id}</span></Tip>
          <span className="text-sub text-muted-foreground">Acquired <b className="text-foreground">{img.local} (UTC{img.offset >= 0 ? '+' : '−'}{Math.abs(img.offset)})</b></span>
        </div>
      </div>
      <Divider />
      <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
        {f('Provider', src.provider)}
        {f('Satellite · Sensor', src.platform)}
        {f('Resolution', src.res)}
        {f('Cloud cover', img.cloud === null ? null : `${img.cloud}%`)}
        {f('Bands', src.bandsLabel)}
        {f('Processing level', src.level)}
        {f('AOI coverage', `${(coverage(aoi, img) * 100).toFixed(1)}%`)}
        {f('CRS', utm(lng, lat))}
      </div>
    </>
  )
}
function ImgThumb({ img }: { img: Img }) {
  const s = useStore(), aoi = appliedAoi(s)!
  const R = raster(aoi, img, SOURCE[img.source].kind === 'SAR' ? 'VV' : 'true', false)
  const url = rasterCanvas(R, { ...s.layer, gain: 1, gamma: 1 }, [-1, 1], false).toDataURL()
  return <img src={url} alt="" width={56} height={56} className="shrink-0 rounded-sm bg-muted [image-rendering:pixelated]" />
}

// 아코디언
function Accordion({ id, title, summary, reset, children }: { id: keyof State['accordions']; title: string; summary: string; reset?: () => void; children: ReactNode }) {
  const s = useStore(), open = s.accordions[id]
  const toggle = () => set({ accordions: { ...s.accordions, [id]: !open } })
  return (
    <Card className="relative min-h-11 flex-none">
      <CardHead className="cursor-pointer" onClick={toggle}>
        <span className="shrink-0 text-title">{title}</span>
        <span className="min-w-0 flex-1 truncate text-sub text-muted-foreground">{open ? '' : summary}</span>
        {open && reset && <span onClick={e => e.stopPropagation()}><Btn size="icon-s" tip="Reset" onClick={reset}><RotateCcw size={16} className="text-muted-foreground" /></Btn></span>}
        <Btn size="icon-s" label={open ? 'Collapse' : 'Expand'} onClick={e => { e.stopPropagation(); toggle() }}>{open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</Btn>
      </CardHead>
      {open && <CardBody sep className="scroll">{children}</CardBody>}
    </Card>
  )
}

function AnalysisCard() {
  const s = useStore()
  const [open, setOpen] = useState(false)
  const src = SOURCE[s.activeSourceId!], a = ANALYSIS[s.analysis.id]
  const targets = s.compare?.kind === 'source' ? s.compare.targets.map(t => SOURCE[t.sourceId]) : [src]
  const kinds = new Set(targets.map(t => t.kind === 'HS' ? 'EO' : t.kind))
  const items = ANALYSES.filter(x => x.sources.some(k => kinds.has(k === 'HS' ? 'EO' : k)))
  const reasonOf = (id: string) => {
    const bad = targets.filter(t => unsupported(t, ANALYSIS[id]))
    if (!bad.length) return null
    if (bad.length === targets.length) return unsupported(bad[0], ANALYSIS[id])
    return `${bad.length} target${bad.length > 1 ? 's' : ''} not supported`
  }
  const allBad = (id: string) => targets.every(t => unsupported(t, ANALYSIS[id]))
  const noQA = !s.compare && !hasQA(src.id)
  const groups = [...new Set(items.map(x => x.group))]
  const cur = analysisFor(s, s.activeSourceId)
  const summary = `${a.label} · Masking ${cur.cloudMask && !noQA ? 'on' : 'off'} · ${s.analysis.shared || s.compare ? 'Shared' : `${src.name.split(' · ')[0]} only`}`
  return (
    <Accordion id="analysis" title="Analysis" summary={summary}>
      <div className="flex flex-col gap-1.5">
        <span className="text-strong">Visualization & index</span>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button type="button" className={cn(field(), 'h-9 w-full gap-1.5')} aria-haspopup="listbox">
              <span className="text-strong">{a.label}</span><span className="flex-1 text-left text-sub text-muted-foreground">{a.group}</span>
              {reasonOf(a.id) && <span className="text-sub text-muted-foreground">{reasonOf(a.id)}</span>}
              <ChevronDown size={14} className="text-muted-foreground" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="max-h-[min(420px,calc(var(--radix-popover-content-available-height)-16px))] w-(--radix-popover-trigger-width)">
            {groups.map(g => (
              <div key={g} className="flex flex-col">
                <MenuGroup>{g}</MenuGroup>
                {items.filter(x => x.group === g).map(x => {
                  const r = reasonOf(x.id), on = x.id === s.analysis.id
                  return (
                    <Btn key={x.id} variant="menu" on={on} disabled={allBad(x.id)} tip={x.formula} onClick={() => { setAnalysis(x.id); setOpen(false) }}>
                      <span className="w-3.5 shrink-0">{on && <Check size={14} />}</span>
                      <span className="flex-1 text-left">{x.label}</span>
                      {r && <span className="text-sub text-disabled">{r}</span>}
                    </Btn>
                  )
                })}
              </div>
            ))}
          </PopoverContent>
        </Popover>
      </div>
      <Toggle label="Cloud masking" on={cur.cloudMask && !noQA} disabled={noQA} note={noQA ? 'No cloud data' : undefined}
        onChange={v => set(st => (st.analysis.shared || st.compare ? { analysis: { ...st.analysis, cloudMask: v } } : { analysis: { ...st.analysis, cloudMask: v } }))} />
      <Divider />
      <Toggle label="Apply to all sources" on={s.analysis.shared || !!s.compare} disabled={!!s.compare} note={s.compare ? 'Always shared while comparing' : undefined}
        onChange={v => set(st => ({ analysis: { ...st.analysis, shared: v }, perSource: v ? {} : st.perSource }))} />
      {noQA && <span className="-mt-2 text-sub text-muted-foreground">No cloud data, so cloud masking can't be applied.</span>}
    </Accordion>
  )
}

const LAYER0 = { visible: true, opacity: 0.8, ramp: 'red-green' as Ramp, legend: true, gain: 1, gamma: 1 }
function LayerCard() {
  const s = useStore()
  const L = s.layer, idx = isIndex(s), a = ANALYSIS[s.analysis.id], range = displayRange(s), def = a.range ?? [-1, 1]
  const [rampOpen, setRampOpen] = useState(false)
  const upd = (p: Partial<State['layer']>) => set(st => ({ layer: { ...st.layer, ...p } }))
  const summary = idx ? `${a.label} · Opacity ${Math.round(L.opacity * 100)}% · Legend ${L.legend ? 'on' : 'off'}` : `${a.label} · Opacity ${Math.round(L.opacity * 100)}%`
  const RAMP_NAMES: [Ramp, string][] = [['gray', 'Grayscale'], ['green', 'Green'], ['red-green', 'Red–Green']]
  const off = !L.visible
  return (
    <Accordion id="layer" title="Layer" summary={summary} reset={() => set({ layer: { ...LAYER0, range: undefined } })}>
      <Toggle label="Show layer" on={L.visible} onChange={v => upd({ visible: v })} />
      <Slider label="Opacity" display={`${Math.round(L.opacity * 100)}%`} min={0} max={100} value={Math.round(L.opacity * 100)} disabled={off} onChange={v => upd({ opacity: v / 100 })} />
      {idx ? (
        <>
          <div className="flex items-center gap-2">
            <span className="flex-1">Color ramp</span>
            <Popover open={rampOpen} onOpenChange={setRampOpen}>
              <PopoverTrigger asChild>
                <button type="button" className={cn(field(), 'w-[170px] gap-1.5')} disabled={off}>
                  <span className="h-2 w-10 shrink-0 rounded-[2px] border border-foreground" style={{ background: rampCss(L.ramp) }} />
                  <span className="flex-1 text-left">{RAMP_NAMES.find(r => r[0] === L.ramp)![1]}</span><ChevronDown size={14} className="text-muted-foreground" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-(--radix-popover-trigger-width)">
                {RAMP_NAMES.map(([r, n]) => (
                  <Btn key={r} variant="menu" on={L.ramp === r} onClick={() => { upd({ ramp: r }); setRampOpen(false) }}>
                    <span className="h-2 w-10 shrink-0 rounded-[2px] border border-foreground" style={{ background: rampCss(r) }} />{n}
                  </Btn>
                ))}
              </PopoverContent>
            </Popover>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="flex-1">Display range</span>
            <RangeInput value={range[0]} disabled={off} onCommit={v => v < range[1] && upd({ range: [v, range[1]] })} label="Display range minimum" />
            <span className="text-muted-foreground">~</span>
            <RangeInput value={range[1]} disabled={off} onCommit={v => v > range[0] && upd({ range: [range[0], v] })} label="Display range maximum" />
          </div>
          {(range[0] !== def[0] || range[1] !== def[1]) && <span className="-mt-2 text-sub text-muted-foreground">Default {def[0]} ~ {def[1]}{a.unit ? ` ${a.unit}` : ''}</span>}
        </>
      ) : (
        <>
          <Slider label="Gain" display={`${L.gain.toFixed(1)}×`} min={0.5} max={2} step={0.1} value={L.gain} disabled={off} onChange={v => upd({ gain: v })} />
          <Slider label="Gamma" display={L.gamma.toFixed(1)} min={0.5} max={2.5} step={0.1} value={L.gamma} disabled={off} onChange={v => upd({ gamma: v })} />
        </>
      )}
      <Toggle label="Show legend" on={idx && L.legend} disabled={!idx || off} onChange={v => upd({ legend: v })} />
    </Accordion>
  )
}
function RangeInput({ value, onCommit, disabled, label }: { value: number; onCommit: (v: number) => void; disabled?: boolean; label: string }) {
  const [t, setT] = useState<string | null>(null)
  const commit = () => { if (t !== null) { const v = parseFloat(t.replace('−', '-')); if (!isNaN(v)) onCommit(v) } setT(null) }
  return <input className={cn(field(), 'w-16 text-center')} aria-label={label} disabled={disabled} value={t ?? String(+value.toFixed(2)).replace('-', '−')}
    onChange={e => setT(e.target.value)} onBlur={commit} onKeyDown={e => e.key === 'Enter' && commit()} />
}

const MAP0: State['mapDisplay'] = { basemap: 'map', labels: true, aoiOutline: true, footprint: true }
function MapCard() {
  const s = useStore()
  const M = s.mapDisplay
  const upd = (p: Partial<State['mapDisplay']>) => set(st => ({ mapDisplay: { ...st.mapDisplay, ...p } }))
  const names = { map: 'Map', satellite: 'Satellite', plain: 'Plain' }
  const summary = [names[M.basemap], M.labels && 'Labels', M.aoiOutline && 'AOI outline', M.footprint && !s.compare && 'Image footprint'].filter(Boolean).join(' · ')
  return (
    <Accordion id="map" title="Map" summary={summary} reset={() => set({ mapDisplay: MAP0 })}>
      <div className="flex flex-col gap-1.5">
        <span className="text-strong">Basemap</span>
        <Segmented value={M.basemap} items={[['map', 'Map'], ['satellite', 'Satellite'], ['plain', 'Plain']]} onChange={v => upd({ basemap: v })} />
      </div>
      <Toggle label="Labels" on={M.labels} onChange={v => upd({ labels: v })} />
      <Toggle label="AOI outline" on={M.aoiOutline} disabled={!s.appliedAoiId} onChange={v => upd({ aoiOutline: v })} />
      <Toggle label="Image footprint" on={M.footprint && !s.compare} disabled={!!s.compare || !activeImage(s)} onChange={v => upd({ footprint: v })} />
    </Accordion>
  )
}

// 범례
export function Legend({ layout }: { layout: Layout }) {
  const s = useStore()
  const a = ANALYSIS[s.analysis.id]
  if (s.screen !== 'workspace' || a.kind !== 'index' || !s.layer.legend || !s.layer.visible) return null
  if (!s.compare && unsupported(SOURCE[s.activeSourceId!], a)) return null
  const [lo, hi] = displayRange(s), def = a.range!
  const n = (v: number) => String(+v.toFixed(2)).replace('-', '−')
  return (
    <div className="absolute z-9 flex h-[65px] w-[184px] flex-col justify-center gap-1 rounded-2xl border border-foreground bg-background px-3" style={{ left: layout.x0, bottom: layout.rowBottom }}>
      <div className="flex items-center gap-1.5">
        <span className="text-sub-strong">{a.label}</span>
        {!s.compare && <span className="min-w-0 truncate text-sub text-muted-foreground">{SOURCE[s.activeSourceId!].name.split(' · ')[0]}</span>}
        <span className="flex-1 text-right text-small text-muted-foreground">{a.unit ?? 'Unitless'}</span>
      </div>
      <div className="h-1.5 border border-foreground" style={{ background: rampCss(s.layer.ramp) }} />
      <div className="flex items-center justify-between text-small text-muted-foreground">
        <span>{lo > def[0] ? '≤' : ''}{n(lo)}</span><span>{n((lo + hi) / 2)}</span><span>{hi < def[1] ? '≥' : ''}{n(hi)}</span>
      </div>
    </div>
  )
}
