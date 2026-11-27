// 분석 결과
import { ANALYSIS, SOURCE, longReason, unsupported } from '../data/catalog'
import { hasQA, nearest, stats, type Img, type Stats } from '../data/mock'
import { fmtCoord, fmtNum, fmtPct, fmtShort, monthName, toDay } from '../data/util'
import { rampCss } from '../map/render'
import { activeImage, analysisFor, appliedAoi, compareTargets, displayRange, periodImages, set, useStore, wsImages, type State } from '../store'
import { cn } from '@/lib/utils'
import { Divider, Mark, Segmented, Spinner, markColor, useLagged } from '../ui'

const W = 296

type Row = { key: string; color?: number; label: string; img?: Img; stat: Stats | null; reason?: string }
type Series = { color?: number; pts: { date: string; v: number | null }[]; used?: string }

function compute(s: State) {
  const aoi = appliedAoi(s)!, a = ANALYSIS[s.analysis.id], range = displayRange(s)
  const maskFor = (src: string) => analysisFor(s, src).cloudMask && hasQA(src)
  const series = (src: string, color?: number, used?: string): Series => ({
    color, used, pts: periodImages(s, src).map(im => ({ date: im.date, v: stats(aoi, im, a.id, maskFor(src), range)?.mean ?? null })),
  })
  const row = (key: string, src: string, img: Img | undefined, label: string, color?: number): Row => {
    const bad = unsupported(SOURCE[src], a)
    if (bad) return { key, color, label, stat: null, reason: bad }
    if (!img) return { key, color, label, stat: null, reason: 'No image' }
    const st = stats(aoi, img, a.id, maskFor(src), range)
    return { key, color, label, img, stat: st, reason: st ? undefined : 'No valid pixels' }
  }
  if (s.compare?.kind === 'source') {
    const t = compareTargets(s)
    const rows = t.map(x => row(x.key, x.sourceId, nearest(wsImages(s, x.sourceId), x.date), SOURCE[x.sourceId].name.split(' · ')[0], x.color))
    return { rows, series: t.flatMap((x, i) => (unsupported(SOURCE[x.sourceId], a) ? [] : [series(x.sourceId, x.color, rows[i].img?.date)])) }
  }
  if (s.compare?.kind === 'time') {
    const src = s.activeSourceId!, list = wsImages(s, src)
    const rows = compareTargets(s).map(x => row(x.key, src, list.find(im => im.date === x.date), fmtShort(x.date), x.color))
    return { rows, series: [series(src)] }
  }
  const img = activeImage(s)
  return { rows: [row('one', s.activeSourceId!, img, '')], series: [series(s.activeSourceId!, undefined, img?.date)] }
}

export function Results() {
  const s = useStore()
  const aoi = appliedAoi(s)!, a = ANALYSIS[s.analysis.id], range = displayRange(s)
  const key = JSON.stringify([aoi.id, aoi.updatedAt, s.analysis, s.perSource, s.activeSourceId, s.currentDate, s.period, s.compare, range])
  const lag = useLagged(key, () => compute(s), 300)
  const v = lag.value
  const cmp = !!s.compare, point = aoi.kind === 'point'
  const ref = s.compare?.kind === 'time' ? undefined : s.currentDate
  const head = `${a.label} · ${point ? 'Point' : 'Whole AOI'}${ref ? ` · ${cmp ? 'Reference ' : ''}${fmtShort(ref)}` : ''}`
  const graph = cmp ? s.graphTab : point ? 'time' : s.graphTab
  return (
    <>
      <div className="-mt-0.5 flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-strong">{head}</span>
        {lag.loading && <Spinner />}
      </div>
      {!v ? <div className="h-40 shrink-0 rounded-2xl bg-muted" /> : (
        <div className={cn('flex flex-col gap-3', lag.loading && 'opacity-40')}>
          {!cmp && <Summary row={v.rows[0]} point={point} unit={a.unit} s={s} />}
          {(cmp || !point) && (
            <Segmented value={graph} items={cmp ? [['time', 'Over time'], ['dist', 'Distribution']] : [['dist', 'Distribution'], ['time', 'Over time']]} onChange={g => set({ graphTab: g })} />
          )}
          {!cmp && point && <span className="text-strong">Over time</span>}
          {graph === 'dist'
            ? cmp ? <Boxes rows={v.rows} range={range} ramp={s.layer.ramp} hover={s.hover} def={a.range!} /> : v.rows[0].stat && <Histogram st={v.rows[0].stat} range={range} ramp={s.layer.ramp} def={a.range!} />
            : <TimeChart series={v.series} s={s} />}
          {cmp && <Table rows={v.rows} point={point} unit={a.unit} hover={s.hover} pick={s.detailPick} />}
        </div>
      )}
    </>
  )
}

function Summary({ row, point, unit, s }: { row: Row; point: boolean; unit?: string; s: State }) {
  if (!row.stat) {
    const src = SOURCE[s.activeSourceId!]
    const msg = row.reason === 'No image' ? 'No image to display at this point.' : row.reason === 'No valid pixels' ? 'No valid pixels left after cloud masking.' : longReason(src, ANALYSIS[s.analysis.id])
    return <span>{msg}</span>
  }
  const st = row.stat
  if (point) return (
    <div className="flex flex-col"><span className="text-num-xl">{fmtNum(st.mean, unit)}</span><span className="text-sub text-muted-foreground">{fmtCoord(appliedAoi(s)!.coords[0])}</span></div>
  )
  const kv = (k: string, v: number) => <span className="flex flex-col"><span className="text-sub text-muted-foreground">{k}</span><span className="text-strong">{fmtNum(v, unit)}</span></span>
  return (
    <>
      <div className="flex items-end gap-3.5">
        <span className="flex flex-col"><span className="text-sub text-muted-foreground">Mean</span><span className="text-num-l">{fmtNum(st.mean, unit)}</span></span>
        {kv('Median', st.median)}{kv('Min', st.min)}{kv('Max', st.max)}
      </div>
      <span className="-mt-1.5 text-sub text-muted-foreground">{fmtPct(st.valid)} valid · {fmtPct(st.masked)} cloud masked</span>
    </>
  )
}

const ticks = (range: [number, number], def: [number, number], unit?: string) => {
  const n = (v: number) => fmtNum(v, unit).replace(/\.?0+$/, '') || '0'
  return [(range[0] > def[0] ? '≤' : '') + n(range[0]), n((range[0] + range[1]) / 2), (range[1] < def[1] ? '≥' : '') + n(range[1])]
}

function Histogram({ st, range, ramp, def }: { st: Stats; range: [number, number]; ramp: State['layer']['ramp']; def: [number, number] }) {
  const H = 96, max = Math.max(...st.hist, 0.01), bw = W / 20
  const x = (v: number) => ((v - range[0]) / (range[1] - range[0])) * W
  return (
    <div className="flex flex-col gap-1">
      <svg width={W} height={H} className="overflow-visible text-small">
        {st.hist.map((h, i) => <rect key={i} x={i * bw + 1} y={H - (h / max) * (H - 14)} width={bw - 2} height={(h / max) * (H - 14)} className="fill-border-strong" />)}
        <text x={0} y={9} className="fill-muted-foreground">{Math.round(max * 100)}%</text>
        {st.mean >= range[0] && st.mean <= range[1] && <>
          <line x1={x(st.mean)} x2={x(st.mean)} y1={4} y2={H} className="stroke-foreground" strokeDasharray="3 3" />
          <text x={x(st.mean) + 4} y={12} className="fill-foreground">Mean</text>
        </>}
      </svg>
      <div className="h-1.5 border border-foreground" style={{ background: rampCss(ramp) }} />
      <div className="flex items-center justify-between text-small text-muted-foreground">{ticks(range, def).map((t, i) => <span key={i}>{t}</span>)}</div>
    </div>
  )
}

function TimeChart({ series, s }: { series: Series[]; s: State }) {
  const H = 120, p = s.period!, t0 = toDay(p[0]), t1 = toDay(p[1]), span = Math.max(1, t1 - t0)
  const vals = series.flatMap(x => x.pts.map(q => q.v)).filter((v): v is number => v !== null)
  if (!vals.length) return <span className="text-sub text-muted-foreground">No valid values in this period.</span>
  let lo = Math.min(...vals), hi = Math.max(...vals)
  const pad = Math.max(0.05, (hi - lo) * 0.12); lo -= pad; hi += pad
  const x = (d: string) => ((toDay(d) - t0) / span) * W, y = (v: number) => 8 + (1 - (v - lo) / (hi - lo)) * (H - 22)
  const months: { x: number; label: string }[] = []
  for (let d = new Date(p[0].slice(0, 8) + '01T00:00:00Z'); d.getTime() / 864e5 <= t1; d.setUTCMonth(d.getUTCMonth() + 1, 1)) {
    const iso = d.toISOString().slice(0, 10)
    if (toDay(iso) >= t0) months.push({ x: x(iso), label: d.getUTCMonth() === 0 ? String(d.getUTCFullYear()) : monthName(d.getUTCMonth()) })
  }
  const step = Math.ceil(months.length / 6)
  const unit = ANALYSIS[s.analysis.id].unit
  const cmpTime = s.compare?.kind === 'time' ? s.compare : undefined
  return (
    <svg width={W} height={H + 4} className="overflow-visible text-small">
      {[lo + pad, hi - pad].map((v, i) => <g key={i}><line x1={0} x2={W} y1={y(v)} y2={y(v)} className="stroke-divider" /><text x={0} y={y(v) - 3} className="fill-muted-foreground">{fmtNum(v, unit)}</text></g>)}
      {months.map((m, i) => i % step === 0 && <text key={i} x={m.x} y={H + 2} className="fill-muted-foreground">{m.label}</text>)}
      {s.compare?.kind === 'source' && <line x1={x(s.currentDate!)} x2={x(s.currentDate!)} y1={0} y2={H - 12} className="stroke-foreground" strokeWidth={1} strokeDasharray="3 3" />}
      {cmpTime?.cursors.map(c => <line key={c.date} x1={x(c.date)} x2={x(c.date)} y1={0} y2={H - 12} stroke={markColor(c.color)} strokeWidth={2} />)}
      {series.map((se, si) => {
        const pts = se.pts.filter(q => q.v !== null) as { date: string; v: number }[]
        const color = se.color === undefined ? 'var(--foreground)' : markColor(se.color)
        const i = s.compare?.kind === 'source' ? s.compare.targets.findIndex(t => t.color === se.color) : -1
        const dim = s.hover !== undefined && i >= 0 && s.hover !== i
        return (
          <g key={si} opacity={dim ? 0.2 : 1} onMouseEnter={() => i >= 0 && set({ hover: i })} onMouseLeave={() => i >= 0 && set({ hover: undefined })}>
            <polyline points={pts.map(q => `${x(q.date)},${y(q.v)}`).join(' ')} fill="none" stroke={se.color === undefined ? 'var(--border-strong)' : color} strokeWidth={s.hover === i ? 2.5 : 1.5} />
            {!s.compare && pts.map(q => (
              <circle key={q.date} cx={x(q.date)} cy={y(q.v)} r={q.date === se.used ? 4 : 2} className={cn('cursor-pointer stroke-border-strong', q.date === se.used ? 'fill-foreground' : 'fill-background')} onClick={() => set({ currentDate: q.date })}>
                <title>{fmtShort(q.date)} · {fmtNum(q.v, unit)}</title>
              </circle>
            ))}
            {s.compare?.kind === 'source' && se.used && (() => { const q = pts.find(z => z.date === se.used); return q && <circle cx={x(q.date)} cy={y(q.v)} r={4} fill={color} className="stroke-background" /> })()}
            {cmpTime && pts.filter(q => cmpTime.cursors.some(c => c.date === q.date)).map(q => {
              const c = cmpTime.cursors.find(cc => cc.date === q.date)!
              return <circle key={q.date} cx={x(q.date)} cy={y(q.v)} r={4} fill={markColor(c.color)} className="stroke-background" />
            })}
          </g>
        )
      })}
    </svg>
  )
}

function Boxes({ rows, range, ramp, hover, def }: { rows: Row[]; range: [number, number]; ramp: State['layer']['ramp']; hover?: number; def: [number, number] }) {
  const x = (v: number) => Math.max(0, Math.min(W, ((v - range[0]) / (range[1] - range[0])) * W))
  return (
    <div className="flex flex-col gap-1">
      {rows.map((r, i) => {
        const st = r.stat, c = r.color === undefined ? 'var(--foreground)' : markColor(r.color)
        return (
          <svg key={r.key} width={W} height={16} className="text-small" opacity={hover !== undefined && hover !== i ? 0.25 : 1} onMouseEnter={() => set({ hover: i })} onMouseLeave={() => set({ hover: undefined })}>
            {st ? <>
              <line x1={x(st.min)} x2={x(st.max)} y1={8} y2={8} stroke={c} strokeWidth={1.5} />
              <rect x={x(st.q1)} y={2} width={Math.max(2, x(st.q3) - x(st.q1))} height={12} className="fill-background" stroke={c} strokeWidth={hover === i ? 2.5 : 1.5} />
              <line x1={x(st.median)} x2={x(st.median)} y1={2} y2={14} stroke={c} strokeWidth={2} />
              {st.min < range[0] && <text x={0} y={12} fill={c}>≤</text>}
              {st.max > range[1] && <text x={W - 6} y={12} fill={c}>≥</text>}
            </> : <text x={0} y={12} className="fill-muted-foreground">{r.reason}</text>}
          </svg>
        )
      })}
      <div className="mt-1 h-1.5 border border-foreground" style={{ background: rampCss(ramp) }} />
      <div className="flex items-center justify-between text-small text-muted-foreground">{ticks(range, def).map((t, i) => <span key={i}>{t}</span>)}</div>
    </div>
  )
}

function Table({ rows, point, unit, hover, pick }: { rows: Row[]; point: boolean; unit?: string; hover?: number; pick: number }) {
  const cols = point ? ['Value'] : ['Mean', 'Min', 'Max', 'Valid']
  const grid = `minmax(0,1fr) ${cols.map(() => '44px').join(' ')}`
  return (
    <div className="flex flex-col">
      <Divider className="mb-1.5" />
      <div className="grid gap-1 px-1 text-right text-sub text-muted-foreground" style={{ gridTemplateColumns: grid }}><span />{cols.map(c => <span key={c}>{c}</span>)}</div>
      {rows.map((r, i) => (
        <div key={r.key} role="button" onMouseEnter={() => set({ hover: i })} onMouseLeave={() => set({ hover: undefined })} onClick={() => set({ detailPick: i })}
          className={cn('grid h-7 cursor-pointer items-center gap-1 rounded-md px-1 text-right', hover === i && 'bg-muted', hover !== undefined && hover !== i && 'opacity-50', pick === i && 'outline outline-border')}
          style={{ gridTemplateColumns: grid }}>
          <span className="flex min-w-0 items-center gap-1.5 text-left"><Mark color={r.color} /><span className="min-w-0 truncate">{r.label}</span></span>
          {r.stat ? (point ? <span className="text-strong">{fmtNum(r.stat.mean, unit)}</span> : <>
            <span className="text-strong">{fmtNum(r.stat.mean, unit)}</span><span>{fmtNum(r.stat.min, unit)}</span><span>{fmtNum(r.stat.max, unit)}</span><span>{fmtPct(r.stat.valid)}</span>
          </>) : <span className="text-right text-sub text-muted-foreground" style={{ gridColumn: `span ${cols.length}` }}>{r.reason}</span>}
        </div>
      ))}
    </div>
  )
}
