// 소스 · 분석 · AOI · 지명 표

export const TODAY = '2025-09-30'

export type Kind = 'EO' | 'SAR' | 'HS'
export type Band = 'R' | 'G' | 'B' | 'NIR' | 'RE' | 'SWIR1' | 'SWIR2' | 'VV' | 'VH'

export type Source = {
  id: string; name: string; provider: string; kind: Kind
  res: string; resM: number; cycle: number; irregular?: boolean
  start: string; end?: string; bands: Band[]; cloudQA: boolean
  bias: number; platform: string; level: string; bandsLabel: string; utc: string
}

const RGBN: Band[] = ['R', 'G', 'B', 'NIR']
const RGBNS: Band[] = [...RGBN, 'SWIR1', 'SWIR2']

export const SOURCES: Source[] = [
  { id: 's2', name: 'Sentinel-2 · L2A', provider: 'Copernicus', kind: 'EO', res: '10–60 m', resM: 10, cycle: 5, start: '2017-03-28', bands: [...RGBNS, 'RE'], cloudQA: true, bias: 0, platform: 'Sentinel-2A / MSI', level: 'L2A', bandsLabel: 'RGB + NIR + Red edge + SWIR · 13 bands', utc: '02:15' },
  { id: 'l9', name: 'Landsat-9', provider: 'USGS', kind: 'EO', res: '30 m', resM: 30, cycle: 16, start: '2021-11-01', bands: RGBNS, cloudQA: true, bias: -0.02, platform: 'Landsat 9 / OLI-2', level: 'L2SP', bandsLabel: 'RGB + NIR + SWIR · 11 bands', utc: '02:05' },
  { id: 'l8', name: 'Landsat-8', provider: 'USGS', kind: 'EO', res: '30 m', resM: 30, cycle: 16, start: '2013-04-11', bands: RGBNS, cloudQA: true, bias: -0.03, platform: 'Landsat 8 / OLI', level: 'L2SP', bandsLabel: 'RGB + NIR + SWIR · 11 bands', utc: '02:10' },
  { id: 'sv2a', name: 'SV-2A', provider: 'StellarVision', kind: 'EO', res: '0.5 m', resM: 0.5, cycle: 9, irregular: true, start: '2023-03-02', bands: RGBN, cloudQA: true, bias: 0.02, platform: 'SV-2A / MSI-4', level: 'Surface reflectance', bandsLabel: 'RGB + NIR · 4 bands', utc: '01:55' },
  { id: 'ps', name: 'PlanetScope', provider: 'Planet', kind: 'EO', res: '3 m', resM: 3, cycle: 1, start: '2017-01-05', bands: [...RGBN, 'RE'], cloudQA: true, bias: 0.03, platform: 'PlanetScope / SuperDove', level: 'Surface reflectance', bandsLabel: 'RGB + NIR + Red edge · 8 bands', utc: '01:40' },
  { id: 'spot7', name: 'SPOT-7', provider: 'Airbus', kind: 'EO', res: '1.5 m', resM: 1.5, cycle: 20, irregular: true, start: '2014-09-15', end: '2023-03-17', bands: RGBN, cloudQA: false, bias: -0.01, platform: 'SPOT-7 / NAOMI', level: 'Ortho', bandsLabel: 'RGB + NIR · 4 bands', utc: '02:20' },
  { id: 'k3a', name: 'KOMPSAT-3A', provider: 'KARI', kind: 'EO', res: '0.55 m', resM: 0.55, cycle: 14, irregular: true, start: '2015-06-10', bands: RGBN, cloudQA: true, bias: 0.01, platform: 'KOMPSAT-3A / AEISS-A', level: 'L1G', bandsLabel: 'RGB + NIR · 4 bands', utc: '02:25' },
  { id: 'pleiades', name: 'Pléiades', provider: 'Airbus', kind: 'EO', res: '0.5 m', resM: 0.5, cycle: 12, irregular: true, start: '2012-12-20', bands: RGBN, cloudQA: true, bias: 0.015, platform: 'Pléiades 1A / HiRI', level: 'Ortho', bandsLabel: 'RGB + NIR · 4 bands', utc: '02:00' },
  { id: 's1', name: 'Sentinel-1', provider: 'Copernicus', kind: 'SAR', res: '10 m', resM: 10, cycle: 12, start: '2014-10-03', bands: ['VV', 'VH'], cloudQA: false, bias: 0, platform: 'Sentinel-1A / C-SAR', level: 'GRD', bandsLabel: 'VV + VH', utc: '09:30' },
  { id: 'k5', name: 'KOMPSAT-5', provider: 'KARI', kind: 'SAR', res: '1 m', resM: 1, cycle: 18, irregular: true, start: '2013-08-22', bands: ['VV'], cloudQA: false, bias: 0, platform: 'KOMPSAT-5 / COSI', level: 'L1D', bandsLabel: 'VV', utc: '09:30' },
  { id: 'enmap', name: 'EnMAP', provider: 'DLR', kind: 'HS', res: '30 m', resM: 30, cycle: 27, irregular: true, start: '2022-04-20', bands: [...RGBNS, 'RE'], cloudQA: true, bias: 0, platform: 'EnMAP / HSI', level: 'L2A', bandsLabel: '224 bands · 420–2450 nm', utc: '02:30' },
]
export const SOURCE: Record<string, Source> = Object.fromEntries(SOURCES.map(s => [s.id, s]))

// 분석 종류
export type Analysis = {
  id: string; label: string; group: string; kind: 'visual' | 'index'
  needs: Band[]; range?: [number, number]; formula?: string; unit?: string; sources: Kind[]
}
export const ANALYSES: Analysis[] = [
  { id: 'true', label: 'True Color', group: 'Visualization', kind: 'visual', needs: ['R', 'G', 'B'], sources: ['EO', 'HS'] },
  { id: 'false', label: 'False Color', group: 'Visualization', kind: 'visual', needs: ['NIR', 'R', 'G'], sources: ['EO', 'HS'] },
  { id: 'swir', label: 'SWIR Composite', group: 'Visualization', kind: 'visual', needs: ['SWIR2', 'NIR', 'R'], sources: ['EO', 'HS'] },
  { id: 'NDVI', label: 'NDVI', group: 'Vegetation', kind: 'index', needs: ['NIR', 'R'], range: [-1, 1], formula: '(NIR − R) / (NIR + R)', sources: ['EO', 'HS'] },
  { id: 'EVI', label: 'EVI', group: 'Vegetation', kind: 'index', needs: ['NIR', 'R', 'B'], range: [-1, 1], formula: '2.5 × (NIR − R) / (NIR + 6R − 7.5B + 1)', sources: ['EO', 'HS'] },
  { id: 'SAVI', label: 'SAVI', group: 'Vegetation', kind: 'index', needs: ['NIR', 'R'], range: [-1, 1], formula: '1.5 × (NIR − R) / (NIR + R + 0.5)', sources: ['EO', 'HS'] },
  { id: 'NDRE', label: 'NDRE', group: 'Vegetation', kind: 'index', needs: ['NIR', 'RE'], range: [-1, 1], formula: '(NIR − RedEdge) / (NIR + RedEdge)', sources: ['EO', 'HS'] },
  { id: 'NDWI', label: 'NDWI', group: 'Water', kind: 'index', needs: ['G', 'NIR'], range: [-1, 1], formula: '(G − NIR) / (G + NIR)', sources: ['EO', 'HS'] },
  { id: 'MNDWI', label: 'MNDWI', group: 'Water', kind: 'index', needs: ['G', 'SWIR1'], range: [-1, 1], formula: '(G − SWIR1) / (G + SWIR1)', sources: ['EO', 'HS'] },
  { id: 'NDMI', label: 'NDMI', group: 'Moisture', kind: 'index', needs: ['NIR', 'SWIR1'], range: [-1, 1], formula: '(NIR − SWIR1) / (NIR + SWIR1)', sources: ['EO', 'HS'] },
  { id: 'NBR', label: 'NBR', group: 'Fire', kind: 'index', needs: ['NIR', 'SWIR2'], range: [-1, 1], formula: '(NIR − SWIR2) / (NIR + SWIR2)', sources: ['EO', 'HS'] },
  { id: 'NDBI', label: 'NDBI', group: 'Urban', kind: 'index', needs: ['SWIR1', 'NIR'], range: [-1, 1], formula: '(SWIR1 − NIR) / (SWIR1 + NIR)', sources: ['EO', 'HS'] },
  { id: 'NDSI', label: 'NDSI', group: 'Snow', kind: 'index', needs: ['G', 'SWIR1'], range: [-1, 1], formula: '(G − SWIR1) / (G + SWIR1)', sources: ['EO', 'HS'] },
  { id: 'VV', label: 'VV', group: 'Visualization', kind: 'visual', needs: ['VV'], sources: ['SAR'] },
  { id: 'VH', label: 'VH', group: 'Visualization', kind: 'visual', needs: ['VH'], sources: ['SAR'] },
  { id: 'dual', label: 'Dual-pol Composite', group: 'Visualization', kind: 'visual', needs: ['VV', 'VH'], sources: ['SAR'] },
  { id: 'VHVV', label: 'VH/VV', group: 'Index', kind: 'index', needs: ['VV', 'VH'], range: [-15, 0], formula: 'VH − VV (dB)', unit: 'dB', sources: ['SAR'] },
  { id: 'RVI', label: 'RVI', group: 'Index', kind: 'index', needs: ['VV', 'VH'], range: [0, 1], formula: '4 × VH / (VV + VH) (linear)', sources: ['SAR'] },
]
export const ANALYSIS: Record<string, Analysis> = Object.fromEntries(ANALYSES.map(a => [a.id, a]))

const BAND_NAME: Partial<Record<Band, string>> = { NIR: 'NIR', RE: 'red-edge', SWIR1: 'SWIR', SWIR2: 'SWIR', B: 'blue', VH: 'VH', VV: 'VV' }

/** 미지원 사유, 지원하면 null */
export function unsupported(src: Source, a: Analysis): string | null {
  if (!a.sources.includes(src.kind)) return 'Not supported'
  const miss = a.needs.find(b => !src.bands.includes(b))
  return miss ? `No ${BAND_NAME[miss] ?? miss} band` : null
}
export const longReason = (src: Source, a: Analysis) => {
  const miss = a.needs.find(b => !src.bands.includes(b))
  const name = miss === 'VH' || miss === 'VV' ? `${miss} polarization` : `${BAND_NAME[miss!] ?? miss} band`
  return `This source has no ${name} needed for ${a.label}.`
}
export const defaultAnalysis = (k: Kind) => (k === 'SAR' ? 'VV' : 'true')

// 기본 AOI
export type LandCover = [number, number, number, number] // 도시 / 식생 / 물 / 나지
export type AOI = {
  id: string; name: string; kind: 'polygon' | 'point'
  shape?: 'rect' | 'circle' | 'polygon'
  coords: [number, number][]        // [lng, lat], polygon은 닫지 않은 꼭짓점
  circle?: { center: [number, number]; r: number } // m
  updatedAt: string; cover?: LandCover
}

const rect = (lat: number, lng: number, wKm: number, hKm: number): [number, number][] => {
  const dLat = hKm / 2 / 111, dLng = wKm / 2 / (111 * Math.cos((lat * Math.PI) / 180))
  return [[lng - dLng, lat + dLat], [lng + dLng, lat + dLat], [lng + dLng, lat - dLat], [lng - dLng, lat - dLat]]
}
const pentagon = (lat: number, lng: number, rKm: number): [number, number][] =>
  Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2
    return [lng + (rKm * Math.cos(a)) / (111 * Math.cos((lat * Math.PI) / 180)), lat - (rKm * Math.sin(a)) / 111] as [number, number]
  })

export const DEFAULT_AOIS: AOI[] = [
  { id: 'gangnam', name: 'Gangnam Area', kind: 'polygon', shape: 'polygon', coords: pentagon(37.5, 127.04, 2.18), updatedAt: '2025-09-28T10:00:00Z', cover: [0.7, 0.18, 0.07, 0.05] },
  { id: 'hangang', name: 'Lower Han River', kind: 'polygon', shape: 'rect', coords: rect(37.58, 126.8, 8.5, 5.66), updatedAt: '2025-09-20T10:00:00Z', cover: [0.25, 0.15, 0.5, 0.1] },
  { id: 'jeju-east', name: 'East Jeju', kind: 'polygon', shape: 'rect', coords: rect(33.45, 126.85, 12, 8.56), updatedAt: '2025-09-12T10:00:00Z', cover: [0.08, 0.62, 0.2, 0.1] },
  { id: 'seoulforest', name: 'Seoul Forest Station', kind: 'point', coords: [[127.0374, 37.5443]], updatedAt: '2025-09-05T10:00:00Z', cover: [0.2, 0.7, 0.05, 0.05] },
]

export const FIRE = { aoi: 'jeju-east', date: '2025-04-12' }

// 지명 [영어 이름, 상위, 중심 lat, lng, 반경 km, 별칭]
type PlaceRow = [string, string, number, number, number, string]
const PLACE_ROWS: PlaceRow[] = [
  ['Seoul', 'South Korea', 37.5665, 126.978, 18, '서울, 서울특별시, ソウル'],
  ['Gangnam-gu', 'Seoul, South Korea', 37.4959, 127.0664, 3.5, '강남구, 강남, 江南区'],
  ['Gangnam-dong', 'Jinju, Gyeongsangnam-do, South Korea', 35.1781, 128.1076, 1.2, '강남동'],
  ['Seocho-gu', 'Seoul, South Korea', 37.4769, 127.0378, 4, '서초구, 서초'],
  ['Songpa-gu', 'Seoul, South Korea', 37.5145, 127.1059, 3.5, '송파구, 송파'],
  ['Seongdong-gu', 'Seoul, South Korea', 37.5506, 127.0409, 2.6, '성동구, 성동'],
  ['Mapo-gu', 'Seoul, South Korea', 37.5663, 126.9019, 3.2, '마포구, 마포'],
  ['Gangseo-gu', 'Seoul, South Korea', 37.5509, 126.8495, 4, '강서구, 강서'],
  ['Jongno-gu', 'Seoul, South Korea', 37.5735, 126.979, 3, '종로구, 종로'],
  ['Gimpo-si', 'Gyeonggi-do, South Korea', 37.6153, 126.7156, 9, '김포시, 김포'],
  ['Goyang-si', 'Gyeonggi-do, South Korea', 37.6584, 126.832, 9, '고양시, 고양'],
  ['Incheon', 'South Korea', 37.4563, 126.7052, 15, '인천, 인천광역시'],
  ['Busan', 'South Korea', 35.1796, 129.0756, 16, '부산, 부산광역시'],
  ['Jeju-si', 'Jeju-do, South Korea', 33.4996, 126.5312, 14, '제주시, 제주'],
  ['Seogwipo-si', 'Jeju-do, South Korea', 33.2541, 126.56, 16, '서귀포시, 서귀포'],
  ['Gujwa-eup', 'Jeju-si, South Korea', 33.52, 126.84, 7, '구좌읍, 구좌'],
  ['Seongsan-eup', 'Seogwipo-si, South Korea', 33.43, 126.89, 6, '성산읍, 성산'],
  ['Pyoseon-myeon', 'Seogwipo-si, South Korea', 33.33, 126.8, 6, '표선면, 표선'],
  ['Jeju-do', 'South Korea', 33.38, 126.55, 40, '제주도, 제주특별자치도'],
  ['Gyeonggi-do', 'South Korea', 37.4, 127.25, 70, '경기도, 경기'],
  ['Tokyo', 'Japan', 35.6762, 139.6503, 25, '東京, 도쿄, とうきょう'],
  ['Shibuya', 'Tokyo, Japan', 35.6618, 139.7041, 2.5, '渋谷区, 시부야'],
  ['Osaka', 'Japan', 34.6937, 135.5023, 14, '大阪, 오사카'],
  ['Paris', 'Île-de-France, France', 48.8566, 2.3522, 9, '파리'],
  ['Lyon', 'Auvergne-Rhône-Alpes, France', 45.764, 4.8357, 7, '리옹'],
  ['California', 'United States', 37.2, -119.5, 400, '캘리포니아, CA'],
  ['Los Angeles', 'California, United States', 34.0522, -118.2437, 30, '로스앤젤레스, LA'],
  ['San Francisco', 'California, United States', 37.7749, -122.4194, 9, '샌프란시스코, SF'],
  ['Berlin', 'Germany', 52.52, 13.405, 18, '베를린'],
  ['Singapore', 'Singapore', 1.3521, 103.8198, 18, '싱가포르, 新加坡'],
]
export type Place = { name: string; parent: string; lat: number; lng: number; bbox: [number, number, number, number]; aliases: string[] }
export const PLACES: Place[] = PLACE_ROWS.map(([name, parent, lat, lng, r, al]) => {
  const dLat = r / 111, dLng = r / (111 * Math.cos((lat * Math.PI) / 180))
  return { name, parent, lat, lng, bbox: [lng - dLng, lat - dLat, lng + dLng, lat + dLat], aliases: al.split(',').map(s => s.trim()) }
})
// 랜드마크 (점 AOI 이름용)
export const LANDMARKS: [string, number, number][] = [
  ['Seoul Forest Station', 37.5443, 127.0374], ['Gangnam Station', 37.4979, 127.0276], ['Yeouido Park', 37.5256, 126.9226],
  ['Seongsan Ilchulbong', 33.4581, 126.9425], ['Gimpo Airport', 37.5587, 126.7945], ['Namsan Tower', 37.5512, 126.9882],
]

export const ACCOUNTS = [
  { name: 'Jaehyeok Yang', email: 'name@example.com', tokens: 12400 },
  { name: 'StellarHub Lab', email: 'lab@example.com', tokens: 3000 },
]

