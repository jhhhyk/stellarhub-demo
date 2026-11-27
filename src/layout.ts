// 화면 격자 (px)
import { useEffect, useState } from 'react'
import type { State } from './store'

export const OUT = 16, GAP = 12, LEFT_W = 280, RIGHT_W = 320, ZOOM_H = 65
/** 최소 화면 너비 */
export const MIN_W = 960
/** compact 기준 너비 */
export const COMPACT_W = 1280

export function useWindow() {
  const [s, set] = useState({ W: window.innerWidth, H: window.innerHeight })
  useEffect(() => {
    const f = () => set({ W: window.innerWidth, H: window.innerHeight })
    window.addEventListener('resize', f)
    return () => window.removeEventListener('resize', f)
  }, [])
  return s
}

export const timebarRows = (s: State) => (s.compare?.kind === 'source' ? Math.min(4, s.compare.targets.length) : 1)
export const timebarHeight = (s: State) => (s.compare?.kind === 'source' ? 44 + timebarRows(s) * 20 + 32 : 100)

export function layout(s: State, W: number, H: number) {
  const shown = !s.panelsHidden
  const hasLeft = shown && s.screen !== 'main'
  const hasRight = shown && (s.screen === 'workspace' || (s.screen === 'data' && !!s.preview))
  const hasTime = shown && s.screen === 'workspace'
  const compact = W < COMPACT_W
  const x0 = hasLeft ? OUT + LEFT_W + GAP : OUT
  const x1 = hasRight ? W - OUT - RIGHT_W - GAP : W - OUT
  const tbH = hasTime ? timebarHeight(s) : 0
  const rowBottom = hasTime ? OUT + tbH + GAP : OUT
  const floor = compact && hasTime ? rowBottom : OUT
  return {
    W, H, compact, hasLeft, hasRight, hasTime, x0, x1, tbH, rowBottom,
    /** 시간 바 가로 범위 */
    tbLeft: compact ? OUT : x0, tbRight: compact ? W - OUT : x1,
    /** AOI 바 · 미리보기 바 가로 범위 */
    barLeft: compact ? OUT : x0, barRight: compact ? W - OUT : x1,
    zoomBottom: floor,
    leftTop: OUT + 44 + GAP, leftBottom: H - floor - ZOOM_H - GAP,
    rightX: W - OUT - RIGHT_W, rightBottom: H - floor,
    /** 가용 영역 (카드 제외) */
    usable: { left: x0, right: x1, top: OUT + 44 + GAP, bottom: H - rowBottom - (s.aoiBarOpen || s.preview ? 44 + GAP : 0) },
  }
}
export type Layout = ReturnType<typeof layout>
