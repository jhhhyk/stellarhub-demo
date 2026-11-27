import { useEffect } from 'react'
import { MIN_W, layout, useWindow } from './layout'
import { MapView } from './map/MapView'
import { AoiBar } from './panels/AoiBar'
import { LeftColumn, PreviewBar } from './panels/DataPanels'
import { Dialogs } from './panels/Dialogs'
import { Legend, RightColumn } from './panels/RightColumn'
import { TimeBar } from './panels/TimeBar'
import { TopNav, TopRight } from './panels/TopBar'
import { finishMeasure, get, redo, set, setTool, step, togglePlay, undo, useStore } from './store'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useScrollEdges } from './ui'

export default function App() {
  const s = useStore()
  const { W, H } = useWindow()
  const L = layout(s, W, H)
  useKeys()
  useScrollEdges()
  if (W < MIN_W) return <div className="fixed inset-0 z-200 flex items-center justify-center bg-background text-title">Best viewed on a wider screen</div>
  const shown = !s.panelsHidden
  return (
    <TooltipProvider>
      <MapView layout={L} />
      {/* 화면별 카드 등장 애니메이션 */}
      {shown && <div className="contents [--panel-enter:panel-enter] data-[screen=data]:[--panel-enter:data-enter] data-[screen=workspace]:[--panel-enter:workspace-enter]" data-screen={s.screen}>
        <TopNav />
        <TopRight layout={L} />
        {L.hasLeft && <LeftColumn layout={L} />}
        {L.hasRight && <RightColumn layout={L} />}
        {L.hasTime && <TimeBar layout={L} />}
        <Legend layout={L} />
        {s.screen === 'data' && s.preview && <PreviewBar layout={L} />}
        {s.aoiBarOpen && <AoiBar layout={L} stacked={s.screen === 'data' && !!s.preview} />}
      </div>}
      <Dialogs />
    </TooltipProvider>
  )
}

/** 단축키 */
function useKeys() {
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const s = get()
      const typing = (e.target as HTMLElement).closest('input, textarea')
      if (s.dialog) return
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key === '\\') { e.preventDefault(); return set({ panelsHidden: !s.panelsHidden }) }
      if (typing) return
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); return e.shiftKey ? redo() : undo() }
      if (e.key === 'Escape') {
        if (s.panelsHidden) return set({ panelsHidden: false })
        if (s.tool === 'measure') return finishMeasure()
        if (s.tool) return setTool(null)
        if (s.selectedAoiId || s.selectedMeasureId) return set({ selectedAoiId: undefined, selectedMeasureId: undefined })
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (s.selectedMeasureId) return set({ measures: s.measures.filter(m => m.id !== s.selectedMeasureId), selectedMeasureId: undefined })
        if (s.selectedAoiId && s.aoiBarOpen && s.selectedAoiId !== s.appliedAoiId) return set({ dialog: { kind: 'delete', aoiId: s.selectedAoiId } })
      }
      if (e.key === '?') return set({ dialog: { kind: 'shortcuts' } })
      if (s.screen === 'workspace') {
        if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1) }
        if (e.key === 'ArrowRight') { e.preventDefault(); step(1) }
        if (e.key === ' ' && s.compare?.kind !== 'time') { e.preventDefault(); togglePlay() }
      }
      if (s.screen === 'data' && s.preview && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const btn = document.querySelector<HTMLElement>(`[aria-label="${e.key === 'ArrowLeft' ? 'Previous image' : 'Next image'}"]`)
        btn?.click()
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])
}
