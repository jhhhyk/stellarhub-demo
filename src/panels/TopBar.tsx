// 상단 바 · 검색
import { ArrowLeftRight, Check, ChevronLeft, ChevronRight, LogOut, MapPin, Pentagon, Plus, Search, Settings, User, X } from 'lucide-react'
import { useCallback, useState, type ReactNode } from 'react'
import { ACCOUNTS, PLACES } from '../data/catalog'
import { aoiArea } from '../data/mock'
import { fmtArea, fmtCoord } from '../data/util'
import { OUT, type Layout } from '../layout'
import { aoiBounds, map, zoomTo } from '../map/MapView'
import { account, appliedAoi, closeAoiBar, goBack, selectAoi, set, useStore } from '../store'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Btn, Capsule, Menu, MenuGroup, MenuSep, Tip, useDismiss } from '../ui'

const Avatar = ({ size }: { size: number }) => (
  <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-muted" style={{ width: size, height: size }}>
    <User size={size >= 32 ? 18 : 16} />
  </span>
)

export function TopNav() {
  const s = useStore()
  const first = s.screen === 'main'
  const [menu, setMenu] = useState(false)
  const [hover, setHover] = useState(false)
  const close = useCallback(() => setMenu(false), [])
  const ref = useDismiss(menu, close)
  const acc = account(s)
  const expanded = first || hover || menu
  return (
    <div className="absolute z-20 flex items-center gap-2" style={{ left: OUT, top: OUT }}>
      {!first && <Btn variant="circle" tip="Back" onClick={goBack}><ChevronLeft size={18} /></Btn>}
      <Capsule className={cn('gap-1.5 pr-1.5 pl-3.5', first ? 'w-[280px]' : 'w-[228px]')}>
        <span className="shrink-0 text-title">StellarHub</span>
        {s.screen === 'workspace' && <span className="min-w-0 truncate text-sub text-muted-foreground">Analyze Workspace</span>}
        <span className="flex-1" />
        <Btn size="icon-s" tip="Workspace settings" onClick={() => set({ dialog: { kind: 'settings' } })}><Settings size={18} /></Btn>
      </Capsule>
      <div ref={ref} className="relative" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
        <Btn variant="capsule" label="Account" aria-expanded={false} tip={expanded ? undefined : 'Account'}
          className={cn(expanded ? 'pr-3.5 pl-[7px]' : 'w-11 px-0', menu && 'invisible')} onClick={() => setMenu(true)}>
          <Avatar size={expanded ? 28 : 32} />
          {expanded && <Tip text={acc.name.length > 16 ? acc.name : undefined}><span className="max-w-[120px] min-w-0 truncate text-strong">{acc.name}</span></Tip>}
        </Btn>
        {menu && <AccountMenu onClose={close} />}
      </div>
    </div>
  )
}

function AccountMenu({ onClose }: { onClose: () => void }) {
  const s = useStore()
  const acc = account(s)
  const [sub, setSub] = useState(false)
  return (
    <Menu className="top-0 left-0 w-60 animate-account rounded-[22px]">
      <button type="button" className="flex min-h-[38px] w-full items-center gap-2 pb-2 outline-none focus-visible:rounded-2xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring" aria-label="Account" aria-expanded={true} onClick={onClose}>
        <Avatar size={32} />
        <span className="flex min-w-0 flex-1 flex-col text-left"><span className="truncate text-strong">{acc.name}</span><span className="truncate text-sub text-muted-foreground">{acc.email}</span></span>
        <X size={16} aria-hidden="true" />
      </button>
      <div className="mb-1.5 flex h-8 items-center gap-2 rounded-xl border border-divider pr-1 pl-2.5">
        <span className="flex-1 text-sub text-muted-foreground">Tokens</span>
        <span className="text-strong">{acc.tokens.toLocaleString('en-US')}</span>
        <Btn variant="primary" className="h-6 rounded-full px-2.5 text-sub-strong" disabled tip="Coming soon">Top up</Btn>
      </div>
      <MenuSep />
      <Btn variant="menu" disabled tip="Coming soon"><Settings size={16} />Account settings</Btn>
      <div className="relative" onMouseEnter={() => setSub(true)} onMouseLeave={() => setSub(false)}>
        <Btn variant="menu" on={sub} className="aria-pressed:font-normal" onClick={() => setSub(!sub)}><ArrowLeftRight size={16} /><span className="flex-1">Switch account</span><ChevronRight size={14} /></Btn>
        {sub && (
          <Menu className="top-[-6px] left-full ml-1.5 w-[260px]">
            {ACCOUNTS.map((a, i) => (
              <Btn key={a.email} variant="menu" className="h-12" onClick={() => { set({ account: i }); onClose() }}>
                <Avatar size={28} />
                <span className="flex min-w-0 flex-1 flex-col items-start"><span className="max-w-full truncate text-strong">{a.name}</span><span className="max-w-full truncate text-sub text-muted-foreground">{a.email}</span></span>
                {i === s.account && <Check size={14} />}
              </Btn>
            ))}
            <MenuSep />
            <Btn variant="menu" disabled tip="Coming soon"><Plus size={16} />Add account</Btn>
          </Menu>
        )}
      </div>
      <MenuSep />
      <Btn variant="menu" onClick={onClose}><LogOut size={16} />Log out</Btn>
    </Menu>
  )
}

/** 우상단: AOI 캡슐 · 검색 */
export function TopRight({ layout }: { layout: Layout }) {
  const s = useStore()
  const applied = appliedAoi(s)
  const right = layout.hasRight ? layout.W - layout.rightX + 12 : OUT
  const open = s.aoiBarOpen
  return (
    <div className="absolute z-20 flex flex-row-reverse items-start gap-3" style={{ right, top: OUT }}>
      <SearchBox collapsed={layout.hasRight || layout.compact} />
      <Btn variant="capsule" on={open} className="pr-[18px] pl-3.5" tip={open ? 'Close tools' : undefined}
        onClick={() => (open ? closeAoiBar() : set({ aoiBarOpen: true }))}>
        <Pentagon size={18} />
        <span className="max-w-[220px] min-w-0 truncate text-strong">{applied ? applied.name : 'Set AOI'}</span>
      </Btn>
    </div>
  )
}

type Result = { key: string; icon: ReactNode; name: string; sub: string; go: () => void }

function SearchBox({ collapsed }: { collapsed: boolean }) {
  const s = useStore()
  const [q, setQ] = useState('')
  const [focus, setFocus] = useState(false)
  const [hover, setHover] = useState(false)
  const [hi, setHi] = useState(0)
  const [showResults, setShowResults] = useState(false)
  const close = useCallback(() => { setShowResults(false); setFocus(false) }, [])
  const ref = useDismiss(showResults, close)
  const expanded = !collapsed || hover || focus || showResults
  const units = s.settings.units

  const results: { group: string; items: Result[] }[] = []
  const t = q.trim().toLowerCase()
  const aoiItem = (a: (typeof s.aois)[number], sub: string): Result => ({
    key: a.id, icon: a.kind === 'point' ? <MapPin size={16} /> : <Pentagon size={16} />, name: a.name, sub,
    go: () => { zoomTo(aoiBounds(a)); selectAoi(a.id) },
  })
  const aoiSub = (a: (typeof s.aois)[number]) => (a.kind === 'point' ? fmtCoord(a.coords[0]) : fmtArea(aoiArea(a), units))
  if (!t) results.push({ group: 'Saved AOIs', items: s.aois.map(a => aoiItem(a, aoiSub(a) + (a.id === s.appliedAoiId ? ' · Active' : ''))) })
  else {
    const m = t.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/)
    if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180)
      results.push({ group: '', items: [{ key: 'coord', icon: <MapPin size={16} />, name: `${(+m[1]).toFixed(4)}, ${(+m[2]).toFixed(4)}`, sub: 'Coordinates', go: () => map?.flyTo({ center: [+m[2], +m[1]], zoom: 15 }) }] })
    const aois = s.aois.filter(a => a.name.toLowerCase().includes(t))
    if (aois.length) results.push({ group: 'AOIs', items: aois.map(a => aoiItem(a, 'Saved AOI · ' + aoiSub(a))) })
    const regions = PLACES.filter(p => p.name.toLowerCase().includes(t) || p.aliases.some(al => al.toLowerCase().includes(t))).slice(0, 8)
    if (regions.length) results.push({ group: 'Regions', items: regions.map(p => ({ key: p.name + p.parent, icon: <MapPin size={16} />, name: p.name, sub: p.parent, go: () => zoomTo(p.bbox) })) })
  }
  const flat = results.flatMap(g => g.items)
  const pick = (r: Result) => { setQ(r.key === 'coord' ? r.name : r.name); r.go(); setShowResults(false); (document.activeElement as HTMLElement)?.blur(); setFocus(false) }
  const bold = (name: string) => {
    const i = t ? name.toLowerCase().indexOf(t) : -1
    return i < 0 ? name : <>{name.slice(0, i)}<b>{name.slice(i, i + t.length)}</b>{name.slice(i + t.length)}</>
  }

  return (
    <div ref={ref} className="relative" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      {expanded ? (
        <Capsule className={cn('w-80 gap-1.5 px-3.5', focus && 'border-2 px-[13px]')}>
          <input className="min-w-0 flex-1 bg-transparent text-field outline-none placeholder:text-muted-foreground" placeholder="Search regions or AOIs" value={q} aria-label="Search regions or AOIs"
            onFocus={() => { setFocus(true); setShowResults(true); setHi(0) }} onBlur={() => setFocus(false)}
            onChange={e => { setQ(e.target.value); setShowResults(true); setHi(0) }}
            onKeyDown={e => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(flat.length - 1, h + 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, h - 1)) }
              if (e.key === 'Enter' && flat[hi]) pick(flat[hi])
              if (e.key === 'Escape') { close(); (e.target as HTMLInputElement).blur() }
            }} />
          {q && <Btn size="icon-s" tip="Clear" onClick={() => setQ('')}><X size={18} className="text-muted-foreground" /></Btn>}
          <Search size={20} />
        </Capsule>
      ) : (
        <Btn variant="circle" tip="Search" onClick={() => setFocus(true)}><Search size={18} /></Btn>
      )}
      {showResults && expanded && (
        <Menu className="scroll top-[52px] left-0 max-h-[480px] w-80">
          {!flat.length && <div className="px-2.5 py-2 text-muted-foreground">No results</div>}
          {results.map((g, gi) => (
            <div key={g.group + gi} className="flex flex-col">
              {gi > 0 && <MenuSep />}
              {g.group && <MenuGroup>{g.group}</MenuGroup>}
              {g.items.map(r => {
                const idx = flat.indexOf(r)
                return (
                  <button key={r.key} type="button" className={cn(buttonVariants({ variant: 'menu' }), 'h-12', idx === hi && 'bg-muted')} onMouseEnter={() => setHi(idx)} onMouseDown={e => e.preventDefault()} onClick={() => pick(r)}>
                    {r.icon}
                    <span className="flex min-w-0 flex-1 flex-col items-start"><span className="max-w-[250px] truncate">{bold(r.name)}</span><span className="max-w-[250px] truncate text-sub text-muted-foreground">{r.sub}</span></span>
                  </button>
                )
              })}
            </div>
          ))}
        </Menu>
      )}
    </div>
  )
}
