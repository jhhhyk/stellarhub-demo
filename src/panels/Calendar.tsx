// 날짜 범위 선택
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { fromDay, isISODate, monthName, toDay } from '../data/util'
import { cn } from '@/lib/utils'
import { Btn, Divider, field } from '../ui'

const pad = (n: number) => String(n).padStart(2, '0')

export function RangeCalendar({ value, onChange }: { value: [string, string] | undefined; onChange: (v: [string, string]) => void }) {
  const [a, b] = value ?? ['', '']
  const [editing, setEditing] = useState<0 | 1>(0)
  const [texts, setTexts] = useState<[string, string]>([a, b])
  const [bad, setBad] = useState<[boolean, boolean]>([false, false])
  const [view, setView] = useState(() => (b || a || '2025-09-30').slice(0, 7))
  const [picker, setPicker] = useState(false)
  const y = +view.slice(0, 4), mo = +view.slice(5, 7)

  const commit = (i: 0 | 1, v: string) => {
    const t: [string, string] = [...texts] as [string, string]
    t[i] = v
    setTexts(t)
    const ok = isISODate(v)
    setBad(bd => (i ? [bd[0], !ok && !!v] : [!ok && !!v, bd[1]]))
    if (!ok) return
    const next: [string, string] = i ? [a || v, v] : [v, b || v]
    if (next[0] > next[1]) next[i ? 0 : 1] = v
    setTexts(next)
    onChange(next)
    setView(v.slice(0, 7))
  }
  // 두 번 클릭 범위 선택
  const [anchor, setAnchor] = useState<string | null>(null)
  const clickDay = (d: string) => {
    if (!anchor) { setAnchor(d); setTexts([d, '']); setEditing(1); return }
    const r: [string, string] = anchor <= d ? [anchor, d] : [d, anchor]
    setAnchor(null); setTexts(r); onChange(r); setEditing(0)
  }
  const first = toDay(`${view}-01`), dow = new Date(first * 86400000).getUTCDay(), days = new Date(Date.UTC(y, mo, 0)).getUTCDate()
  const start = texts[0], end = texts[1]

  return (
    <div className="flex w-64 flex-col gap-2">
      <div className="flex items-center gap-1.5">
        {[0, 1].map(i => (
          <input key={i} className={cn(field(bad[i] || editing === i), 'w-0 flex-1')} placeholder={i ? 'End date' : 'Start date'}
            aria-label={i ? 'End date' : 'Start date'} value={texts[i]} onFocus={() => setEditing(i as 0 | 1)} onChange={e => commit(i as 0 | 1, e.target.value)} />
        )).reduce((acc: React.ReactNode[], el, i) => (i ? [...acc, <span key="t" className="text-muted-foreground">~</span>, el] : [el]), [])}
      </div>
      <div className="flex items-center">
        <Btn size="icon" tip="Previous month" onClick={() => setView(fromDay(first - 1).slice(0, 7))}><ChevronLeft size={16} /></Btn>
        <Btn size="m" className="flex-1 font-bold" onClick={() => setPicker(!picker)}>{monthName(mo - 1)} {y}</Btn>
        <Btn size="icon" tip="Next month" onClick={() => setView(fromDay(first + days).slice(0, 7))}><ChevronRight size={16} /></Btn>
      </div>
      {picker ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1">
            {Array.from({ length: 13 }, (_, i) => 2013 + i).map(yy => <Btn key={yy} size="s" on={yy === y} onClick={() => setView(`${yy}-${pad(mo)}`)}>{yy}</Btn>)}
          </div>
          <Divider className="mx-0" />
          <div className="grid grid-cols-4 gap-1">
            {Array.from({ length: 12 }, (_, i) => <Btn key={i} size="s" on={i + 1 === mo} onClick={() => { setView(`${y}-${pad(i + 1)}`); setPicker(false) }}>{monthName(i)}</Btn>)}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-7 gap-y-0.5">
          {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => <span key={d} className="h-5 text-center text-small text-muted-foreground">{d}</span>)}
          {Array.from({ length: dow }, (_, i) => <span key={'e' + i} />)}
          {Array.from({ length: days }, (_, i) => {
            const d = `${view}-${pad(i + 1)}`, isEnd = d === start || d === end, inR = start && end && d > start && d < end
            return (
              <button key={d} type="button" onClick={() => clickDay(d)} className={cn('flex h-7 items-center justify-center', inR && 'bg-muted')}>
                <span className={cn('flex size-[26px] items-center justify-center rounded-full', isEnd && 'bg-foreground font-bold text-background')}>{i + 1}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
