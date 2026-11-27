// 시간 탐색 바
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, Pause, Play, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent as RPE } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { SOURCE } from '../data/catalog'
import { nearest } from '../data/mock'
import { fmtDate, fmtDiff, fmtMonth, fmtPeriod, fmtShort, monthName, toDay } from '../data/util'
import { OUT, type Layout } from '../layout'
import {
  activeImage, addTimeCursor, compareTargets, defaultPeriod, endCompare, moveTimeCursor, periodImages, removeTimeCursor, set, setPeriod, startTimeCompare, step, togglePlay, useStore, wsImages, type State,
} from '../store'
import { Btn, Card, CardBody, CardHead, Mark, Tip, VSep, markColor } from '../ui'
import { RangeCalendar } from './Calendar'

const NAME_W = 128

export function TimeBar({ layout }: { layout: Layout }) {
  const s = useStore()
  const src = SOURCE[s.activeSourceId!]
  const cmpS = s.compare?.kind === 'source' ? s.compare : undefined
  const cmpT = s.compare?.kind === 'time' ? s.compare : undefined
  const img = activeImage(s)
  const list = periodImages(s, s.activeSourceId!)
  const p = s.period!
  // 좁으면 축약
  const narrow = layout.tbRight - layout.tbLeft < 820
  return (
    <Card className="z-8 overflow-visible" style={{ left: layout.tbLeft, right: layout.W - layout.tbRight, bottom: OUT, height: layout.tbH }}>
      <CardHead>
        {cmpS ? <span className="text-title" style={{ width: NAME_W - 12 }}>Compare · {cmpS.targets.length}</span>
          : <span className="min-w-0 truncate text-title" style={{ maxWidth: NAME_W }}>{src.name.split(' · ')[0]}</span>}
        <VSep />
        <Btn size="icon-s" tip="Previous" kbd="←" onClick={() => step(-1)}><ChevronLeft size={16} /></Btn>
        {!cmpT && <Btn size="icon-s" tip={s.playing ? 'Pause' : 'Play'} kbd="Space" onClick={togglePlay}>{s.playing ? <Pause size={16} /> : <Play size={16} />}</Btn>}
        <Btn size="icon-s" tip="Next" kbd="→" onClick={() => step(1)}><ChevronRight size={16} /></Btn>
        {cmpT ? (
          <div className="hide-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
            {cmpT.cursors.map((c, i) => (
              <Btn key={c.date} size="s" on={cmpT.selected === i} onClick={() => set({ compare: { ...cmpT, selected: i } })}><Mark color={c.color} />{fmtDate(c.date)}</Btn>
            ))}
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="shrink-0 text-title whitespace-nowrap">{s.currentDate ? (narrow ? fmtShort(s.currentDate) : fmtDate(s.currentDate)) : ''}</span>
            {cmpS ? <span className="truncate text-sub text-muted-foreground">Reference date</span> : img && <span className="truncate text-sub text-muted-foreground">{img.local} (UTC+{img.offset})</span>}
          </div>
        )}
        <PeriodButton s={s} count={list.length} narrow={narrow} />
        <Btn size="s" variant="secondary" disabled={!!cmpS || list.length < 2} tip={cmpS ? 'End compare first' : narrow ? 'Add date' : undefined} onClick={() => (cmpT ? addTimeCursor() : startTimeCompare())}><Plus size={14} />{!narrow && 'Add date'}</Btn>
        {cmpT && <Btn size="s" variant="secondary" onClick={endCompare}>Done</Btn>}
      </CardHead>
      <Band s={s} p={p} />
    </Card>
  )
}

function PeriodButton({ s, count, narrow }: { s: State; count: number; narrow: boolean }) {
  const [open, setOpen] = useState(false)
  const p = s.period!
  const all = wsImages(s, s.activeSourceId!)
  const [draft, setDraft] = useState<[string, string]>(p)
  useEffect(() => setDraft(p), [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const n = periodImages({ ...s, period: draft }, s.activeSourceId!).length
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Btn size="s" variant="secondary" on={open} className="font-medium aria-pressed:font-medium"><Calendar size={14} />{narrow ? `${fmtMonth(p[0])} – ${fmtMonth(p[1])}` : fmtPeriod(p[0], p[1])} · {count} images<ChevronDown size={14} className="text-muted-foreground" /></Btn>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" sideOffset={12} className="w-[282px] gap-2.5 p-3">
          <span className="text-strong">Period</span>
          <RangeCalendar key={draft.join()} value={draft} onChange={setDraft} />
          <span className="text-sub text-muted-foreground">Available {all[0]?.date.slice(0, 7).replace('-', '.')} – {all.at(-1)?.date.slice(0, 7).replace('-', '.')} · {n} images in period</span>
          <div className="flex items-center gap-2">
            <Btn size="m" variant="secondary" onClick={() => setDraft([all[0].date, all.at(-1)!.date])}>All available</Btn>
            <Btn size="m" variant="secondary" onClick={() => setDraft(defaultPeriod(s, s.activeSourceId!))}>Last 12 months</Btn>
          </div>
          <Btn size="m" variant="primary" disabled={!n} onClick={() => { setPeriod(draft); setOpen(false) }}>Apply</Btn>
      </PopoverContent>
    </Popover>
  )
}

/** 시간 띠 */
function Band({ s, p }: { s: State; p: [string, string] }) {
  const ref = useRef<HTMLDivElement>(null)
  const rowsRef = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(800)
  const [hoverCursor, setHoverCursor] = useState<number | null>(null)
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    if (ref.current) ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  const cmpS = s.compare?.kind === 'source' ? s.compare : undefined
  const cmpT = s.compare?.kind === 'time' ? s.compare : undefined
  const left = cmpS ? NAME_W : 0, bw = Math.max(10, w - left)
  const t0 = toDay(p[0]), span = Math.max(1, toDay(p[1]) - t0)
  const x = (d: string) => left + ((toDay(d) - t0) / span) * bw
  const dateAt = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect(), t = t0 + ((clientX - r.left - left) / bw) * span
    return new Date(Math.round(t) * 864e5).toISOString().slice(0, 10)
  }
  const act = s.activeSourceId!, list = periodImages(s, act)
  const targets = compareTargets(s)

  // 호버 대상 줄로 스크롤
  useEffect(() => {
    if (!cmpS || s.hover === undefined || !rowsRef.current) return
    const row = rowsRef.current.children[s.hover] as HTMLElement | undefined
    row?.scrollIntoView({ block: 'nearest' })
  }, [s.hover, cmpS])

  const drag = (e: RPE, cursorIdx?: number) => {
    if ((e.target as Element).closest('[data-nodrag]')) return
    e.preventDefault()
    const apply = (cx: number) => {
      const d = dateAt(cx)
      if (cmpT) moveTimeCursor(cursorIdx ?? cmpT.selected, d, d >= cmpT.cursors[cursorIdx ?? cmpT.selected].date ? 1 : -1)
      else if (cmpS) set({ currentDate: snapAny(d) })
      else { const n = nearest(list, d); if (n) set({ currentDate: n.date }) }
    }
    apply(e.clientX)
    const mv = (ev: PointerEvent) => apply(ev.clientX)
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up)
  }
  // 공통 커서 위치
  const snapAny = (d: string) => {
    const all = targets.flatMap(t => periodImages(s, t.sourceId))
    return nearest(all, d)?.date ?? d
  }

  const months: { x: number; label: string }[] = []
  for (let d = new Date(p[0].slice(0, 8) + '01T00:00:00Z'); d.getTime() / 864e5 <= toDay(p[1]); d.setUTCMonth(d.getUTCMonth() + 1, 1)) {
    const iso = d.toISOString().slice(0, 10)
    if (toDay(iso) >= t0) months.push({ x: x(iso), label: d.getUTCMonth() === 0 ? `${monthName(0)} ${d.getUTCFullYear()}` : monthName(d.getUTCMonth()) })
  }
  const every = Math.ceil(months.length / Math.max(1, Math.floor(bw / 52)))
  const curX = s.currentDate ? x(s.currentDate) : null

  return (
    <CardBody sep className="flex-1 gap-0.5 px-4 py-1.5">
      <div ref={ref} className="relative flex-1 cursor-pointer select-none" onPointerDown={e => drag(e)}>
        {cmpS ? (
          <div ref={rowsRef} className="scroll absolute inset-0">
            {targets.map((t, i) => {
              const imgs = periodImages(s, t.sourceId), used = nearest(wsImages(s, t.sourceId), s.currentDate!)
              // 기간 밖 영상: 띠 끝
              const ux = used ? Math.max(left, Math.min(left + bw, x(used.date))) : null, c = markColor(t.color), hl = s.hover === i
              return (
                <div key={t.key} onMouseEnter={() => set({ hover: i })} onMouseLeave={() => set({ hover: undefined })}
                  className={cn('relative h-5', hl ? 'bg-muted' : i % 2 && 'bg-stripe', s.hover !== undefined && !hl && 'opacity-50')}>
                  <span className="absolute left-0 flex h-5 items-center gap-1.5 text-sub-medium" style={{ width: NAME_W - 8 }} data-nodrag onClick={() => set({ detailPick: i })}>
                    <Mark color={t.color} /><span className="min-w-0 truncate">{SOURCE[t.sourceId].name.split(' · ')[0]}</span>
                  </span>
                  {imgs.map(im => <span key={im.id} className="absolute top-[5px] h-2.5 w-px bg-tick" style={{ left: x(im.date) }} />)}
                  {ux !== null && curX !== null && ux !== curX && <span className="absolute top-[9px] h-0.5" style={{ left: Math.min(ux, curX), width: Math.abs(ux - curX), background: c }} />}
                  {ux !== null && <Tip text={`${fmtShort(used!.date)} ${fmtDiff(toDay(used!.date) - toDay(s.currentDate!))}`}><span className="absolute top-[3px] h-3.5 w-[3px] rounded-[1.5px]" style={{ left: ux - 1.5, background: c }} /></Tip>}
                </div>
              )
            })}
          </div>
        ) : (
          <>
            <div className="absolute inset-x-0 top-1/2 h-px bg-divider" />
            {list.map(im => <span key={im.id} className="absolute top-[calc(50%-8px)] h-4 w-px bg-tick" style={{ left: x(im.date) }} />)}
          </>
        )}
        {/* 커서 */}
        {cmpT ? cmpT.cursors.map((c, i) => {
          const cx = x(c.date), sel = cmpT.selected === i, col = markColor(c.color), hollow = c.color % 14 >= 7
          return (
            <div key={c.date} className="absolute top-[-2px] bottom-0 w-0" style={{ left: cx }}>
              <span className={cn('absolute top-2.5 bottom-0', sel ? 'left-[-1.5px] w-[3px]' : '-left-px w-0.5')} style={{ background: col }} />
              <span onPointerDown={e => { e.stopPropagation(); set({ compare: { ...cmpT, selected: i } }); drag(e, i) }} onMouseEnter={() => setHoverCursor(i)} onMouseLeave={() => setHoverCursor(null)}
                className={cn('absolute top-0 cursor-grab rounded-[7px] border-2', sel ? '-left-[7px] size-3.5' : '-left-1.5 size-3', !hollow && (sel ? 'border-foreground' : 'border-background'))}
                style={{ background: hollow ? 'var(--background)' : col, borderColor: hollow ? col : undefined }}>
                {hoverCursor === i && (
                  <button type="button" data-nodrag aria-label="Remove date" onPointerDown={e => e.stopPropagation()} onClick={() => removeTimeCursor(i)}
                    className="absolute top-[-8px] left-3 flex size-[18px] items-center justify-center rounded-full border border-border-strong bg-background"><X size={12} /></button>
                )}
              </span>
            </div>
          )
        }) : curX !== null && (
          <div className="pointer-events-none absolute inset-y-0 w-0" style={{ left: curX }}>
            <span className="absolute top-1 bottom-0 -left-px w-0.5 bg-foreground" />
            <span className="absolute top-0 -left-[5px] size-2.5 rounded-full bg-foreground" />
          </div>
        )}
      </div>
      <div className="relative h-3.5">
        {months.map((m, i) => i % every === 0 && <span key={i} className="absolute text-small whitespace-nowrap text-muted-foreground" style={{ left: m.x }}>{m.label}</span>)}
      </div>
    </CardBody>
  )
}
