// 데이터 선택
import { ArrowLeftRight, ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, Plus, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Slider as SliderBase } from '@/components/ui/slider'
import { cn } from '@/lib/utils'
import { ANALYSES, SOURCE, SOURCES, unsupported, type Kind } from '../data/catalog'
import { datedImages, nearest, raster, type Filter } from '../data/mock'
import { fmtDate, fmtMonth, fromDay, toDay } from '../data/util'
import { OUT, LEFT_W, type Layout } from '../layout'
import { rasterCanvas } from '../map/render'
import {
  appliedAoi, endCompare, goBack, listImages, openWorkspace, removeCandidate, set, setActiveSource, startSourceCompare, toggleCandidate, toggleCompareTarget, useStore, wsImages, type State,
} from '../store'
import { Btn, Capsule, Card, CardBody, CardHead, Chip, Divider, Mark, Segmented, Slider, Tip, VSep, field, useLagged } from '../ui'
import { RangeCalendar } from './Calendar'

const KIND_LABEL: Record<Kind, string> = { EO: 'Optical', SAR: 'SAR', HS: 'Hyperspectral' }
const yrs = (a?: string, b?: string) => (a && b ? (a.slice(0, 4) === b.slice(0, 4) ? a.slice(0, 4) : `${a.slice(0, 4)}–${b.slice(0, 4)}`) : '')

/** 좌측 열 */
export function LeftColumn({ layout }: { layout: Layout }) {
  const s = useStore()
  return (
    <>
      <div className="absolute z-5 flex flex-col gap-3" style={{ left: OUT, top: layout.leftTop, width: LEFT_W, maxHeight: layout.leftBottom - layout.leftTop }}>
        <SelectedSources maxHeight={s.screen === 'data' ? Math.round((layout.leftBottom - layout.leftTop) * 0.48) : undefined} />
        {s.screen === 'data' && <DataList />}
      </div>
      {s.screen === 'data' && s.filterOpen && <FilterCard layout={layout} />}
    </>
  )
}

function Thumb({ srcId }: { srcId: string }) {
  const s = useStore()
  const ref = useRef<HTMLCanvasElement>(null)
  const aoi = appliedAoi(s)
  useEffect(() => {
    const c = ref.current, im = aoi && datedImages(aoi, srcId).filter(i => (i.cloud ?? 0) < 40).at(-1)
    if (!c || !im) return
    const R = raster(aoi, im, SOURCE[srcId].kind === 'SAR' ? 'VV' : 'true', false)
    const ctx = c.getContext('2d')!
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, 40, 40)
    ctx.drawImage(rasterCanvas(R, s.layer, [-1, 1], false), 0, 0, 40, 40)
  }, [aoi, srcId]) // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} width={40} height={40} className="size-10 shrink-0 rounded-sm bg-muted" />
}

function SelectedSources({ maxHeight }: { maxHeight?: number }) {
  const s = useStore()
  const ws = s.screen === 'workspace', cmp = s.compare?.kind === 'source' ? s.compare : undefined
  const n = s.candidates.length
  return (
    <Card className={cn('relative min-h-0', maxHeight ? 'flex-none' : 'flex-[0_1_auto]')} style={{ maxHeight }}>
      <CardHead>
        <span className="flex-1 text-title">{cmp ? 'Compare' : 'Selected sources'}</span>
        <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-muted text-sub-strong">{cmp ? cmp.targets.length : n}</span>
        {ws && !cmp && n >= 2 && (
          <Btn size="s" variant="secondary" disabled={!!s.compare} tip={s.compare ? 'End compare first' : undefined} onClick={startSourceCompare}><ArrowLeftRight size={14} />Compare</Btn>
        )}
        {cmp && <Btn size="s" variant="secondary" onClick={endCompare}>Done</Btn>}
      </CardHead>
      <CardBody sep className={cn('scroll gap-1', n ? 'p-2' : 'p-3')}>
        {!n && <div className="py-2 text-center">No sources selected</div>}
        {s.candidates.map(id => <CandidateRow key={id} id={id} s={s} />)}
      </CardBody>
      {n > 0 && !cmp && (
        <CardBody sep className="flex-none">
          {ws ? <Btn size="m" variant="secondary" className="h-9" onClick={goBack}><Plus size={16} />Add source</Btn>
            : <Btn size="l" variant="primary" onClick={openWorkspace}>Open workspace<ArrowRight size={18} /></Btn>}
        </CardBody>
      )}
    </Card>
  )
}

function CandidateRow({ id, s }: { id: string; s: State }) {
  const src = SOURCE[id], ws = s.screen === 'workspace'
  const imgs = ws ? wsImages(s, id) : listImages(s, id)
  const none = listImages(s, id).length === 0
  const cmp = s.compare?.kind === 'source' ? s.compare : undefined
  const target = cmp?.targets.find(t => t.sourceId === id)
  const active = ws && !cmp && s.activeSourceId === id
  const hl = cmp && s.hover !== undefined && cmp.targets[s.hover]?.sourceId === id
  const click = () => { if (none) return; if (cmp) toggleCompareTarget(id); else if (ws) setActiveSource(id) }
  return (
    <div role={ws ? 'button' : undefined} tabIndex={ws ? 0 : undefined} onClick={click} onKeyDown={e => e.key === 'Enter' && click()}
      onMouseEnter={() => target && set({ hover: cmp!.targets.indexOf(target) })} onMouseLeave={() => target && set({ hover: undefined })}
      className={cn('flex shrink-0 items-center gap-2.5 rounded-xl border-[1.5px] border-transparent p-1.5 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        active && 'border-border-strong', ws && !none && 'cursor-pointer', none && 'opacity-45', hl && 'bg-muted')}>
      <Thumb srcId={id} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-strong">{src.name}</span>
        <span className="truncate text-sub text-muted-foreground">{KIND_LABEL[src.kind]} · {src.res}</span>
        <span className="truncate text-sub text-muted-foreground">{none ? 'No images' : `${yrs(imgs[0]?.date, imgs.at(-1)?.date)} · ${imgs.length} images`}</span>
      </div>
      {cmp ? <span className="p-[7px]">{target ? <Mark color={target.color} /> : <Mark off />}</span>
        : active ? <span className="p-[7px]"><span className="inline-block size-2.5 rounded-full bg-foreground" /></span>
        : <Btn size="icon-s" tip="Remove" onClick={() => removeCandidate(id)}><X size={14} className="text-muted-foreground" /></Btn>}
    </div>
  )
}

// 데이터 목록
const SORTS: [State['sort'], string][] = [['name', 'Name'], ['resolution', 'Highest resolution'], ['images', 'Most images']]

function querySources(s: State) {
  const f = s.filter
  return SOURCES.filter(src => src.kind === s.category)
    .filter(src => f.maxRes === undefined || src.resM <= f.maxRes)
    .filter(src => f.indices.every(i => !unsupported(src, ANALYSES.find(a => a.id === i)!)))
    .map(src => ({ src, imgs: listImages(s, src.id) }))
    .filter(x => x.imgs.length > 0)
}

function DataList() {
  const s = useStore()
  const [sortOpen, setSortOpen] = useState(false)
  const key = `${s.appliedAoiId}|${s.appliedVersion}|${s.category}|${JSON.stringify(s.filter)}`
  const lag = useLagged(key, () => querySources(s), 400)
  const list = [...(lag.value ?? [])].sort((a, b) =>
    s.sort === 'name' ? a.src.name.localeCompare(b.src.name) : s.sort === 'resolution' ? a.src.resM - b.src.resM : b.imgs.length - a.imgs.length)
  return (
    <Card className="relative min-h-0 flex-[0_1_auto]">
      <CardHead>
        <span className="flex-1 text-title">Data sources</span>
        <Btn size="icon-s" tip="Filters" on={s.filterOpen} onClick={() => set({ filterOpen: !s.filterOpen })}><SlidersHorizontal size={16} /></Btn>
      </CardHead>
      <CardBody sep className="flex-none gap-2 pb-2">
        <Segmented<Kind> value={s.category} items={[['EO', 'EO'], ['SAR', 'SAR'], ['HS', 'HS']]} onChange={v => set({ category: v, preview: undefined, filter: { ...s.filter, indices: [] } })} />
        <Tags />
        <div className="flex h-6 items-center">
          <span className="flex-1 text-sub text-muted-foreground">{lag.loading ? '' : `${list.length} result${list.length === 1 ? '' : 's'}`}</span>
          <Popover open={sortOpen} onOpenChange={setSortOpen}>
            <PopoverTrigger asChild>
              <Btn size="s" className="text-body font-normal">{SORTS.find(x => x[0] === s.sort)![1]}<ChevronDown size={14} className="text-muted-foreground" /></Btn>
            </PopoverTrigger>
            <PopoverContent align="end">
              {SORTS.map(([v, l]) => <Btn key={v} variant="menu" on={s.sort === v} onClick={() => { set({ sort: v }); setSortOpen(false) }}><span className="w-3.5">{s.sort === v && <Check size={14} />}</span>{l}</Btn>)}
            </PopoverContent>
          </Popover>
        </div>
      </CardBody>
      <div className="scroll flex min-h-0 flex-col gap-2 border-t border-divider p-3">
        {lag.loading ? [0, 1, 2].map(i => <div key={i} className="h-[76px] shrink-0 rounded-2xl bg-muted" />)
          : !list.length ? <div className="p-2 text-center">No sources match your filters</div>
          : list.map(({ src, imgs }) => {
            const picked = s.candidates.includes(src.id), previewing = s.preview?.sourceId === src.id
            const all = wsImages(s, src.id)
            return (
              <div key={src.id} role="button" tabIndex={0}
                onClick={() => set({ preview: { sourceId: src.id, date: imgs.at(-1)!.date } })} onKeyDown={e => e.key === 'Enter' && set({ preview: { sourceId: src.id, date: imgs.at(-1)!.date } })}
                className={cn('flex shrink-0 cursor-pointer flex-col gap-0.5 rounded-2xl border border-border p-3.5 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  previewing && 'border-[1.5px] border-border-strong p-[13.5px]')}>
                <div className="flex items-center gap-1.5">
                  <span className="min-w-0 flex-1 truncate text-title">{src.name}</span>
                  {picked && <span className="inline-flex size-5 items-center justify-center rounded-full bg-foreground"><Check size={12} className="text-background" strokeWidth={3} /></span>}
                  <Chip className="rounded-md">Free</Chip>
                </div>
                <span className="truncate text-sub text-muted-foreground">{src.provider} · {KIND_LABEL[src.kind]} · {src.res}</span>
                <span className="truncate text-sub text-muted-foreground">{yrs(all[0]?.date, all.at(-1)?.date)} · {imgs.length} images</span>
              </div>
            )
          })}
      </div>
    </Card>
  )
}

/** 적용 조건 태그 */
function Tags() {
  const s = useStore(), f = s.filter
  const ref = useRef<HTMLDivElement>(null)
  const [fade, setFade] = useState<[boolean, boolean]>([false, false])
  const tags: [string, Partial<Filter>][] = []
  if (f.acquired) tags.push([`${fmtDate(f.acquired[0])} – ${fmtDate(f.acquired[1])}`, { acquired: undefined }])
  if (f.maxRes !== undefined) tags.push([`≤ ${f.maxRes} m`, { maxRes: undefined }])
  if (f.maxCloud !== undefined && s.category !== 'SAR') tags.push([`Cloud ≤ ${f.maxCloud}%`, { maxCloud: undefined }])
  f.indices.forEach(i => tags.push([ANALYSES.find(a => a.id === i)!.label, { indices: f.indices.filter(x => x !== i) }]))
  const upd = () => { const e = ref.current; if (e) setFade([e.scrollLeft > 2, e.scrollLeft + e.clientWidth < e.scrollWidth - 2]) }
  useEffect(upd, [tags.length])
  if (!tags.length) return null
  return (
    <div ref={ref} onScroll={upd} onWheel={e => { if (ref.current && Math.abs(e.deltaY) > Math.abs(e.deltaX)) ref.current.scrollLeft += e.deltaY }}
      className={cn('hide-scroll flex items-center gap-1.5 overflow-x-auto', fade[0] && 'mask-l-from-[calc(100%-24px)]', fade[1] && 'mask-r-from-[calc(100%-24px)]')}>
      {tags.map(([label, patch]) => (
        <Chip key={label} className="pr-1 text-foreground">{label}
          <Btn size="icon-s" className="size-[18px]" tip="Remove" onClick={() => set({ filter: { ...f, ...patch }, preview: undefined })}><X size={12} className="text-muted-foreground" /></Btn>
        </Chip>
      ))}
    </div>
  )
}

// 필터
const RES_STEPS = [1, 5, 10, 30, undefined]
const GROUPS = ['Vegetation', 'Water', 'Moisture', 'Fire', 'Urban', 'Snow', 'Index']

function FilterCard({ layout }: { layout: Layout }) {
  const s = useStore()
  const [d, setD] = useState<Filter>(s.filter)
  const sar = s.category === 'SAR'
  const resI = RES_STEPS.indexOf(d.maxRes)
  const cloudV = d.maxCloud ?? 105
  const indexItems = ANALYSES.filter(a => a.kind === 'index' && a.sources.includes(s.category))
  return (
    <Card className="z-6 w-[300px]" style={{ left: OUT + LEFT_W + 12, top: layout.leftTop, maxHeight: layout.leftBottom - layout.leftTop }}>
      <CardHead><span className="flex-1 text-title">Filters</span><Btn size="icon-s" tip="Close" onClick={() => set({ filterOpen: false })}><X size={16} /></Btn></CardHead>
      <CardBody sep className="scroll">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center"><span className="flex-1">Acquired</span><Btn size="s" variant="secondary" on={!d.acquired} onClick={() => setD({ ...d, acquired: undefined })}>All</Btn></div>
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" className={cn(field(), 'w-full gap-1.5')}>
                <span className={cn('flex-1 text-left', !d.acquired && 'text-muted-foreground')}>{d.acquired?.[0] ?? 'Start date'}</span><span className="text-muted-foreground">~</span>
                <span className={cn('flex-1 text-left', !d.acquired && 'text-muted-foreground')}>{d.acquired?.[1] ?? 'End date'}</span>
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-[282px] p-3"><RangeCalendar value={d.acquired} onChange={v => setD(x => ({ ...x, acquired: v }))} /></PopoverContent>
          </Popover>
        </div>
        <div className="flex flex-col gap-0.5">
          <Slider label="Resolution" display={d.maxRes === undefined ? 'Any' : `≤ ${d.maxRes} m`} min={0} max={4} value={resI} onChange={v => setD({ ...d, maxRes: RES_STEPS[v] })} />
          <div className="flex items-center justify-between text-sub text-muted-foreground">{['1 m', '5 m', '10 m', '30 m', 'Any'].map(t => <span key={t}>{t}</span>)}</div>
        </div>
        <div className="flex flex-col gap-1.5">
          <span>Supported analysis</span>
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" className={cn(field(), 'w-full')}>
                <span className={cn('min-w-0 flex-1 truncate text-left', !d.indices.length && 'text-muted-foreground')}>{d.indices.length ? d.indices.join(', ') : 'Any'}</span><ChevronDown size={14} className="text-muted-foreground" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-(--radix-popover-trigger-width) gap-1.5 p-2.5">
              <div className="flex items-center"><span className="flex-1 text-sub text-muted-foreground">{d.indices.length} selected</span><Btn variant="text" className="text-sub-strong" onClick={() => setD({ ...d, indices: [] })}>Clear</Btn></div>
              <Divider className="-mx-2.5" />
              {GROUPS.map(g => {
                const items = indexItems.filter(a => a.group === g)
                if (!items.length) return null
                return (
                  <div key={g} className="flex flex-col gap-0.5">
                    <span className="text-sub text-muted-foreground">{g}</span>
                    <div className="grid grid-cols-2 gap-0.5">
                      {items.map(a => {
                        const on = d.indices.includes(a.id)
                        return (
                          <Btn key={a.id} variant="menu" className="h-7 gap-1.5 px-1" tip={a.formula}
                            onClick={() => setD({ ...d, indices: on ? d.indices.filter(x => x !== a.id) : [...d.indices, a.id] })}>
                            <span className={cn('inline-flex size-3.5 items-center justify-center rounded-xs border-[1.5px] border-foreground', on ? 'bg-foreground' : 'bg-background')}>{on && <Check size={10} className="text-background" strokeWidth={3} />}</span>
                            <span className={on ? 'text-strong' : ''}>{a.label}</span>
                          </Btn>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </PopoverContent>
          </Popover>
        </div>
        <div className={cn('flex flex-col gap-0.5', sar && 'text-disabled')}>
          <Slider label="Max cloud cover" display={sar ? 'Not applicable' : d.maxCloud === undefined ? 'Any' : `${d.maxCloud}%`} min={0} max={105} step={5} value={cloudV} disabled={sar}
            onChange={v => setD({ ...d, maxCloud: v > 100 ? undefined : v })} />
          <div className="flex items-center justify-between text-sub text-muted-foreground"><span>0%</span><span>Any</span></div>
        </div>
      </CardBody>
      <CardBody sep className="flex-row gap-2">
        <Btn size="m" variant="secondary" onClick={() => setD({ indices: [] })}>Reset</Btn>
        <Btn size="m" variant="primary" className="flex-1" onClick={() => set({ filter: sar ? { ...d, maxCloud: s.filter.maxCloud } : d, preview: undefined })}>Apply</Btn>
      </CardBody>
    </Card>
  )
}

// 미리보기 바
export function PreviewBar({ layout }: { layout: Layout }) {
  const s = useStore()
  const p = s.preview!
  const src = SOURCE[p.sourceId], imgs = listImages(s, p.sourceId)
  const i = imgs.findIndex(im => im.date === p.date)
  const picked = s.candidates.includes(p.sourceId)
  const all = wsImages(s, p.sourceId)
  const [a, b] = s.filter.acquired ?? [all[0]?.date ?? p.date, all.at(-1)?.date ?? p.date]
  const t0 = toDay(a), span = Math.max(1, toDay(b) - t0)
  const go = (d?: string) => d && set({ preview: { ...p, date: d } })
  // 좁으면 날짜 띠 숨김
  const strip = layout.barRight - layout.barLeft >= 760
  return (
    <div className="pointer-events-none absolute z-9 flex justify-center" style={{ left: layout.barLeft, right: layout.W - layout.barRight, bottom: layout.rowBottom }}>
      <div className="pointer-events-auto flex items-center gap-3">
        <Capsule className="max-w-[220px] gap-2 px-[18px]"><span className="min-w-0 truncate text-strong">{src.name}</span><span className="text-sub text-muted-foreground">Free</span></Capsule>
        <Capsule className="gap-0.5">
          <Btn size="icon" tip="Previous image" kbd="←" disabled={i <= 0} onClick={() => go(imgs[i - 1]?.date)}><ChevronLeft size={16} /></Btn>
          <span className="flex min-w-28 flex-col text-center">
            <Tip text={`${fmtDate(a)} – ${fmtDate(b)}`}><span className="text-small text-muted-foreground">Image history{!strip && ` · ${yrs(a, b)}`}</span></Tip>
            <span className="text-strong">{fmtDate(p.date)}</span>
          </span>
          <Btn size="icon" tip="Next image" kbd="→" disabled={i >= imgs.length - 1} onClick={() => go(imgs[i + 1]?.date)}><ChevronRight size={16} /></Btn>
          {strip && <VSep />}
          {/* 미리보기 이력 */}
          {strip && <div className="relative mr-2.5 ml-1.5 w-[200px] pt-5">
            <div className="pointer-events-none absolute inset-x-[7px] top-0 h-5" aria-hidden="true">
              <div className="absolute inset-x-0 top-2.5 h-px bg-divider" />
              {imgs.map(im => <span key={im.id} className="absolute top-2 size-1 -translate-x-1/2 rounded-full bg-tick" style={{ left: `${((toDay(im.date) - t0) / span) * 100}%` }} />)}
            </div>
            <SliderBase bare className="absolute inset-x-0 top-0 cursor-pointer" label="Preview acquisition date" valueText={fmtDate(p.date)}
              min={t0} max={toDay(b)} step={1} value={[toDay(p.date)]} disabled={imgs.length < 2}
              onValueChange={([v]) => go(nearest(imgs, fromDay(v))?.date)}
              onKeyDown={e => {
                const offsets: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }
                if (e.key in offsets) { e.preventDefault(); go(imgs[i + offsets[e.key]]?.date) }
                else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); go((e.key === 'Home' ? imgs[0] : imgs.at(-1))?.date) }
                e.stopPropagation()
              }} />
            <div className="flex items-center justify-between text-small text-muted-foreground"><span>{fmtMonth(a)}</span><span>{fmtMonth(b)}</span></div>
          </div>}
        </Capsule>
        <Btn size="l" variant={picked ? 'ghost' : 'primary'} className={cn(picked && 'border border-foreground bg-muted')} onClick={() => toggleCandidate(p.sourceId)}>
          {picked ? <><Check size={18} />Selected</> : <><Plus size={18} />Select</>}
        </Btn>
        <Btn variant="circle" tip="Close preview" onClick={() => set({ preview: undefined })}><X size={18} /></Btn>
      </div>
    </div>
  )
}
