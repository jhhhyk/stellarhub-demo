// 대화상자: 삭제 확인 · 설정 · 단축키
import { X } from 'lucide-react'
import { useEffect } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { aoiById, applyAoi, deleteAoi, set, useStore } from '../store'
import { Btn, CardBody, CardHead, Chip, MOD, Segmented, Toggle } from '../ui'

export function Dialogs() {
  const s = useStore()
  const d = s.dialog
  const close = () => set({ dialog: undefined })
  // Enter 확인
  useEffect(() => {
    if (!d) return
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && d.kind === 'delete') { e.preventDefault(); deleteAoi(d.aoiId) }
      if (e.key === 'Enter' && d.kind === 'research') { e.preventDefault(); applyAoi(d.aoiId) }
    }
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  }, [d])
  const head = (title: string) => (
    <CardHead><DialogTitle className="flex-1">{title}</DialogTitle><Btn size="icon-s" tip="Close" onClick={close}><X size={16} /></Btn></CardHead>
  )
  const confirm = (title: string, body: string, ok: string, onOk: () => void) => (
    <DialogContent role="alertdialog" className="w-[360px]">
      <CardBody className="gap-1 p-5">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{body}</DialogDescription>
        <div className="mt-4 flex items-center justify-end gap-2">
          <Btn size="m" variant="secondary" onClick={close}>Cancel</Btn>
          <Btn size="m" variant="primary" onClick={onOk}>{ok}</Btn>
        </div>
      </CardBody>
    </DialogContent>
  )
  return (
    <Dialog open={!!d} onOpenChange={o => !o && close()}>
      {d?.kind === 'delete' && confirm(`Delete "${aoiById(s, d.aoiId)?.name}"?`, "This can't be undone.", 'Delete', () => deleteAoi(d.aoiId))}
      {/* 임시 문구 */}
      {d?.kind === 'research' && (() => {
        const a = aoiById(s, d.aoiId)
        return confirm(a?.kind === 'point' ? 'Search this point?' : 'Search this area?',
          `Your selected sources will be cleared, and you'll pick data again for "${a?.name}".`, 'Search', () => applyAoi(d.aoiId))
      })()}
      {d?.kind === 'settings' && (
        <DialogContent className="w-[400px]">
          {head('Workspace settings')}
          <CardBody sep>
            <Toggle label="Show cursor coordinates" on={s.settings.coords} onChange={v => set({ settings: { ...s.settings, coords: v } })} />
            <div className="flex items-center gap-3">
              <span className="flex-1">Units</span>
              <div className="w-[220px]"><Segmented value={s.settings.units} items={[['metric', 'Metric'], ['imperial', 'Imperial']]} onChange={v => set({ settings: { ...s.settings, units: v } })} /></div>
            </div>
          </CardBody>
        </DialogContent>
      )}
      {d?.kind === 'shortcuts' && (
        <DialogContent className="w-[360px]">
          {head('Keyboard shortcuts')}
          <CardBody sep className="gap-1.5">
            {[
              ['Hide panels', `${MOD}\\`], ['Cancel tool · Deselect', 'Esc'], ['Undo', `${MOD}Z`], ['Redo', `${MOD}⇧Z`],
              ['Delete selected', 'Delete'], ['Previous · Next image', '← →'], ['Play · Pause', 'Space'], ['Shortcuts', '?'],
            ].map(([a, k]) => (
              <div key={a} className="flex h-7 items-center"><span className="flex-1">{a}</span><Chip className="text-foreground">{k}</Chip></div>
            ))}
          </CardBody>
        </DialogContent>
      )}
    </Dialog>
  )
}
