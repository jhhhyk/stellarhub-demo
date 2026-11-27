// 목업 데이터 시나리오 검사
import assert from 'node:assert/strict'
import { ANALYSIS, DEFAULT_AOIS, SOURCE, unsupported } from './catalog.ts'
import { coverage, datedImages, filteredImages, imagesFor, nearest, stats } from './mock.ts'

const aoi = Object.fromEntries(DEFAULT_AOIS.map(a => [a.id, a]))

// 결정성
assert.deepEqual(imagesFor(aoi.gangnam, 's2').map(i => i.id).slice(0, 5), imagesFor(aoi.gangnam, 's2').map(i => i.id).slice(0, 5))

// A: Gangnam 4소스 NDVI, 소스별 평균 차이
const ref = '2025-08-19'
const A = ['s2', 'l9', 'sv2a', 'l8'].map(s => {
  const im = nearest(datedImages(aoi.gangnam, s).filter(i => (i.cloud ?? 0) < 60), ref)!
  return { s, date: im.date, mean: stats(aoi.gangnam, im, 'NDVI', true)!.mean }
})
console.log('A', A.map(a => `${a.s} ${a.date} ${a.mean.toFixed(3)}`).join(' · '))
assert.ok(new Set(A.map(a => a.mean.toFixed(3))).size === 4)

// B: East Jeju NBR, 산불 뒤 평균 하락
const s2j = datedImages(aoi['jeju-east'], 's2')
const pre = nearest(s2j, '2025-03-30')!, post = nearest(s2j, '2025-04-24')!
const nPre = stats(aoi['jeju-east'], pre, 'NBR', true)!.mean, nPost = stats(aoi['jeju-east'], post, 'NBR', true)!.mean
console.log('B', pre.date, nPre.toFixed(3), '→', post.date, nPost.toFixed(3), `cloud ${pre.cloud}/${post.cloud}`)
assert.ok(nPost < nPre)

// C: 점 AOI 계절 곡선, 여름 > 겨울
const sf = datedImages(aoi.seoulforest, 's2')
const v = (d: string) => stats(aoi.seoulforest, nearest(sf.filter(i => (i.cloud ?? 0) < 20), d)!, 'NDVI', true)!
assert.equal(v('2025-07-25').n, 1)
console.log('C', v('2025-01-20').mean.toFixed(2), v('2025-07-25').mean.toFixed(2))
assert.ok(v('2025-07-25').mean > v('2025-01-20').mean + 0.3)

// E: SV-2A NBR 지원 안 함 / I: KOMPSAT-5 VH/VV 지원 안 함
assert.equal(unsupported(SOURCE.sv2a, ANALYSIS.NBR), 'No SWIR band')
assert.equal(unsupported(SOURCE.k5, ANALYSIS.VHVV), 'No VH band')
assert.equal(unsupported(SOURCE.s1, ANALYSIS.VHVV), null)

// F: SPOT-7 QA 없음, 2024 이후 0장
assert.equal(SOURCE.spot7.cloudQA, false)
assert.equal(filteredImages(aoi.gangnam, 'spot7', { acquired: ['2024-01-01', '2025-09-30'], indices: [] }).length, 0)

// G: 7월 구름 ≥ 98% + 마스킹 → 유효 픽셀 없음
const july = datedImages(aoi.gangnam, 's2').filter(i => (i.cloud ?? 0) >= 98)
console.log('G', july.length, 'images ≥98% e.g.', july.slice(-3).map(i => i.date).join(', '))
assert.ok(july.length > 0)
assert.equal(stats(aoi.gangnam, july[0], 'NDVI', true), null)

// 고해상도 · 큰 AOI → 포함률 40–80%
const cov = coverage(aoi['jeju-east'], datedImages(aoi['jeju-east'], 'sv2a').at(-1)!)
console.log('coverage sv2a jeju', cov.toFixed(2))
assert.ok(cov > 0.3 && cov < 0.85)

// PlanetScope 같은 날 2장 → 하루 한 장
assert.ok(imagesFor(aoi.gangnam, 'ps').length > datedImages(aoi.gangnam, 'ps').length)
console.log('ok')
