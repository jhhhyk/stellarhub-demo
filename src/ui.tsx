// 공용 컴포넌트
import { Children, isValidElement, useEffect, useRef, useState, type ComponentProps, type MouseEvent, type ReactElement, type ReactNode } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { Slider as SliderBase } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { VariantProps } from 'class-variance-authority'

/** 보이는 글자 유무 */
const hasText = (n: ReactNode): boolean =>
  Children.toArray(n).some(c => typeof c === 'string' || typeof c === 'number' || (isValidElement<{ children?: ReactNode }>(c) && hasText(c.props.children)))

/** 툴팁 */
export function Tip({ text, kbd, children }: { text?: string; kbd?: string; children: ReactElement }) {
  if (!text) return children
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent><span>{text}</span>{kbd && <span className="text-muted-foreground">{kbd}</span>}</TooltipContent>
    </Tooltip>
  )
}

type BtnProps = Omit<ComponentProps<'button'>, 'onClick'> & VariantProps<typeof buttonVariants> & {
  onClick?: (e: MouseEvent<HTMLButtonElement>) => void; tip?: string; kbd?: string; on?: boolean; label?: string
}
/** 버튼 */
export function Btn({ children, onClick, tip, kbd, disabled, on, label, ...rest }: BtnProps) {
  return (
    <Tip text={tip} kbd={kbd}>
      <Button type="button" aria-disabled={disabled || undefined} aria-label={label ?? (hasText(children) ? undefined : tip)} aria-pressed={on}
        {...rest} onClick={e => !disabled && onClick?.(e)}>
        {children}
      </Button>
    </Tip>
  )
}

export function Segmented<T extends string>({ value, items, onChange }: { value: T; items: [T, string][]; onChange: (v: T) => void }) {
  return (
    <ToggleGroup type="single" value={value} onValueChange={v => v && onChange(v as T)}>
      {items.map(([v, label]) => <ToggleGroupItem key={v} value={v}>{label}</ToggleGroupItem>)}
    </ToggleGroup>
  )
}

export function Toggle({ label, on, onChange, disabled, note }: { label: ReactNode; on: boolean; onChange: (v: boolean) => void; disabled?: boolean; note?: string }) {
  return (
    <div className={cn('flex h-8 shrink-0 items-center gap-2', disabled && 'text-disabled')}>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {note && <Tip text={note}><span className="max-w-[170px] truncate text-sub text-muted-foreground">{note}</span></Tip>}
      <Switch checked={on} onCheckedChange={onChange} disabled={disabled} aria-label={typeof label === 'string' ? label : undefined} />
    </div>
  )
}

export function Slider({ value, min, max, step = 1, onChange, disabled, label, display }: {
  value: number; min: number; max: number; step?: number; onChange: (v: number) => void; disabled?: boolean; label: string; display: string
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center"><span className="flex-1">{label}</span><span className="text-strong">{display}</span></div>
      <SliderBase label={label} min={min} max={max} step={step} value={[value]} disabled={disabled} onValueChange={([v]) => onChange(v)} />
    </div>
  )
}

/** 비교 표식 */
export const markColor = (color: number) => `var(--compare-${(color % 7) + 1})`
export function Mark({ color, size = 10, off }: { color?: number; size?: number; off?: boolean }) {
  const st = { width: size, height: size }
  if (off || color === undefined) return <span className="inline-block shrink-0 rounded-full border-2 border-mark-off" style={st} />
  const c = markColor(color), hollow = color % 14 >= 7
  return <span className="inline-block shrink-0 rounded-full" style={{ ...st, background: hollow ? 'transparent' : c, border: hollow ? `2px solid ${c}` : undefined }} />
}

export function Spinner() { return <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-divider border-t-foreground" role="status" aria-label="Loading" /> }

// 카드 · 캡슐 · 메뉴 · 구분선

/** 카드 */
export function Card({ className, ...p }: ComponentProps<'div'>) {
  return <div className={cn('absolute flex animate-panel flex-col overflow-hidden rounded-3xl border border-border-strong bg-card', className)} {...p} />
}
export function CardHead({ className, ...p }: ComponentProps<'div'>) {
  return <div className={cn('flex h-11 shrink-0 items-center gap-2 px-3', className)} {...p} />
}
/** 카드 본문. sep: 위 구분선 */
export function CardBody({ className, sep, ...p }: ComponentProps<'div'> & { sep?: boolean }) {
  return <div className={cn('flex min-h-0 flex-col gap-3 p-3', sep && 'border-t border-divider', className)} {...p} />
}

export function Capsule({ className, ...p }: ComponentProps<'div'>) {
  return <div className={cn('relative flex h-11 shrink-0 animate-pop items-center gap-1 rounded-full border border-foreground bg-background px-1.5', className)} {...p} />
}

/** 메뉴 (부모 기준) */
export function Menu({ className, ...p }: ComponentProps<'div'>) {
  return <div className={cn('absolute z-30 flex min-w-[200px] animate-pop flex-col rounded-3xl border border-border-strong bg-popover p-1.5', className)} {...p} />
}
export const MenuSep = () => <div className="-mx-1.5 my-1 h-px shrink-0 bg-divider" />
export const MenuGroup = ({ children }: { children: ReactNode }) => <div className="px-2.5 pt-2 pb-1 text-sub text-muted-foreground">{children}</div>

/** 가로 구분선 */
export const Divider = ({ className }: { className?: string }) => <div className={cn('-mx-3 h-px shrink-0 bg-divider', className)} />
/** 세로 구분선 */
export const VSep = () => <span className="mx-0.5 h-5 w-px shrink-0 bg-divider" />

export function Chip({ className, ...p }: ComponentProps<'span'>) {
  return <span className={cn('inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-border px-2 text-sub text-muted-foreground', className)} {...p} />
}

/** 입력 칸 스타일. bad: 오류 */
export const field = (bad?: boolean) => cn(
  'flex h-8 min-w-0 items-center rounded-md border border-border bg-background px-2.5 outline-none focus:border-2 focus:border-foreground focus:px-[9px] disabled:text-disabled',
  bad && 'border-2 border-destructive px-[9px]',
)

/** 바깥 클릭 · Esc로 닫기 */
export function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
    const t = setTimeout(() => document.addEventListener('pointerdown', down), 0)
    document.addEventListener('keydown', key, true)
    return () => { clearTimeout(t); document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key, true) }
  }, [open, close])
  return ref
}

/** 지연 계산 */
export function useLagged<T>(key: string, compute: () => T, ms = 260): { value: T | undefined; loading: boolean } {
  const [st, setSt] = useState<{ key?: string; value?: T }>({})
  const fn = useRef(compute)
  fn.current = compute
  useEffect(() => {
    const t = setTimeout(() => setSt({ key, value: fn.current() }), st.key === undefined ? 0 : ms)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return { value: st.value, loading: st.key !== key }
}

/** 스크롤 끝 표시 */
export function useScrollEdges() {
  useEffect(() => {
    const mark = (el: Element) => {
      const e = el as HTMLElement, up = e.scrollTop > 2, down = e.scrollTop + e.clientHeight < e.scrollHeight - 2
      const v = up && down ? 'both' : up ? 'up' : down ? 'down' : ''
      if (e.dataset.more !== v) e.dataset.more = v
    }
    let raf = 0
    const all = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => document.querySelectorAll('.scroll').forEach(mark)) }
    const onScroll = (ev: Event) => { if ((ev.target as Element).classList?.contains('scroll')) mark(ev.target as Element) }
    const mo = new MutationObserver(all)
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] })
    document.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', all)
    all()
    return () => { mo.disconnect(); document.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', all) }
  }, [])
}

export const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform)
export const MOD = isMac ? '⌘' : 'Ctrl '
