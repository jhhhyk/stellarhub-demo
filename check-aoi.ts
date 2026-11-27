// AOI 검색 흐름 검사
import assert from 'node:assert/strict'

// localStorage 대체
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null, setItem: () => {} } })
const { get, set, selectAoi, updateAoi, requestApplyAoi, applyAoi, goBack } = await import('./src/store.ts')
const initial = get()

for (const candidates of [['s2'], ['spot7'], ['s2', 'spot7']]) {
  for (const compare of [undefined, { kind: 'source' as const, targets: candidates.map((sourceId, color) => ({ sourceId, color })) },
    { kind: 'time' as const, cursors: [{ date: '2023-02-01', color: 0 }, { date: '2023-02-15', color: 1 }], selected: 1 }]) {
    set({ ...initial, screen: 'workspace', appliedAoiId: 'gangnam', candidates,
      activeSourceId: candidates.at(-1), currentDate: '2023-02-15', period: ['2023-01-01', '2023-03-01'],
      filter: { acquired: ['2024-01-01', '2025-09-30'], indices: [] },
      analysis: { id: 'NDVI', cloudMask: false, shared: true }, detailTab: 'results', compare })
    selectAoi('gangnam')
    const aoi = get().aois.find(a => a.id === 'gangnam')!
    const coords = aoi.coords.map(([lng, lat]) => [lng + 0.001, lat] as [number, number])
    updateAoi(aoi.id, { coords })
    const before = get()
    requestApplyAoi(aoi.id)
    const after = get()
    assert.equal(after.screen, 'workspace', 'Editing the active AOI must keep the workspace even when the search filter has no images')
    for (const key of ['candidates', 'activeSourceId', 'currentDate', 'period', 'analysis', 'compare', 'layer', 'detailTab'] as const)
      assert.deepEqual(after[key], before[key], `Editing the active AOI must preserve ${key}`)
    assert.equal(after.dialog, undefined)
    assert.equal(after.aoiBarOpen, false)
    assert.equal(after.appliedVersion, before.aois.find(a => a.id === aoi.id)!.updatedAt)
    assert.deepEqual(after.aois.find(a => a.id === aoi.id)!.coords, coords)
  }
}

// 다른 AOI 선택: 초기화 안 함
const before = get()
selectAoi('hangang')
assert.deepEqual(get().candidates, before.candidates)
requestApplyAoi('hangang')
assert.deepEqual(get().dialog, { kind: 'research', aoiId: 'hangang' })
assert.equal(get().appliedAoiId, 'gangnam')
assert.equal(get().screen, 'workspace')
assert.deepEqual(get().candidates, before.candidates)
applyAoi('hangang')
assert.equal(get().screen, 'data')
assert.equal(get().appliedAoiId, 'hangang')
assert.deepEqual(get().candidates, [])
for (const key of ['activeSourceId', 'currentDate', 'period', 'compare', 'dialog'] as const) assert.equal(get()[key], undefined)
assert.deepEqual(get().analysis, before.analysis)
// 다른 AOI 검색: 초기화
for (const backSteps of [1, 2]) {
  set({ ...initial, screen: 'workspace', appliedAoiId: 'gangnam', candidates: ['s2', 'l9'],
    activeSourceId: 's2', currentDate: '2025-08-18', period: ['2024-10-01', '2025-09-30'] })
  for (let i = 0; i < backSteps; i++) goBack()
  selectAoi('gangnam')
  requestApplyAoi('gangnam')
  assert.deepEqual(get().candidates, ['s2', 'l9'], 'Searching the same AOI after leaving must retain selected sources')
  selectAoi('hangang')
  assert.deepEqual(get().candidates, ['s2', 'l9'], 'Selecting an AOI alone must not clear sources')
  requestApplyAoi('hangang')
  assert.equal(get().screen, 'data')
  assert.equal(get().appliedAoiId, 'hangang')
  assert.deepEqual(get().candidates, [], 'Searching another AOI after leaving must clear selected sources')
  for (const key of ['activeSourceId', 'currentDate', 'period', 'compare', 'preview'] as const) assert.equal(get()[key], undefined)
}
console.log('AOI edit/search checks passed')
