import type { Product } from '../types'

export type FitPreference = 'slim' | 'regular' | 'relaxed'

export interface BodyMeasurements {
  height: number
  weight: number
  fitPref: FitPreference
  saved: boolean
}

export interface SmartSizeResult {
  size: 'S' | 'M' | 'L' | 'XL'
  pant: string
  primaryPant: '29' | '30' | '31' | '32' | '34'
  eu: '46' | '48' | '50' | '52'
  note: string
}

const STORAGE_KEY = 'noire.body_measurements.v1'

const DEFAULT_MEASUREMENTS: BodyMeasurements = {
  height: 175,
  weight: 70,
  fitPref: 'regular',
  saved: false,
}

export function loadBodyMeasurements(): BodyMeasurements {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_MEASUREMENTS
    const parsed = JSON.parse(raw) as Partial<BodyMeasurements>
    const height = Math.min(198, Math.max(155, Math.round(Number(parsed.height) || 175)))
    const weight = Math.min(110, Math.max(48, Math.round(Number(parsed.weight) || 70)))
    const fitPref: FitPreference =
      parsed.fitPref === 'slim' || parsed.fitPref === 'relaxed' ? parsed.fitPref : 'regular'
    return { height, weight, fitPref, saved: true }
  } catch {
    return DEFAULT_MEASUREMENTS
  }
}

export function saveBodyMeasurements(m: {
  height: number
  weight: number
  fitPref: FitPreference
}): BodyMeasurements {
  const clean: BodyMeasurements = {
    height: Math.min(198, Math.max(155, Math.round(m.height))),
    weight: Math.min(110, Math.max(48, Math.round(m.weight))),
    fitPref: m.fitPref,
    saved: true,
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      height: clean.height,
      weight: clean.weight,
      fitPref: clean.fitPref,
    }))
  } catch {
    // ignore storage quota failures
  }
  return clean
}

export function computeSmartSize(
  height: number,
  weight: number,
  fitPref: FitPreference,
): SmartSizeResult {
  const fitDelta = fitPref === 'slim' ? -3 : fitPref === 'relaxed' ? 4 : 0
  const score = (height - 160) * 0.55 + (weight - 52) * 0.85 + fitDelta
  if (score < 13) {
    return {
      size: 'S',
      pant: '29',
      primaryPant: '29',
      eu: '46',
      note: 'Ôm gọn vai và eo, tôn chiều cao cho vóc dáng thanh mảnh.',
    }
  }
  if (score < 23) {
    const primaryPant = score < 18 ? '30' : '31'
    return {
      size: 'M',
      pant: '30–31',
      primaryPant,
      eu: '48',
      note: 'Tỷ lệ cân đối tiêu chuẩn, dễ phối sơ mi hoặc len cổ lọ.',
    }
  }
  if (score < 35) {
    return {
      size: 'L',
      pant: '32',
      primaryPant: '32',
      eu: '50',
      note: 'Bờ vai đứng phom nam tính, thoải mái khi di chuyển cả ngày.',
    }
  }
  return {
    size: 'XL',
    pant: '34',
    primaryPant: '34',
    eu: '52',
    note: 'Không gian ngực và vai rộng rãi, giữ trọn nét lịch lãm.',
  }
}

export function getRecommendedProductSize(product: Product, result: SmartSizeResult): string {
  const isPants = product.category === 'shorts' || product.category === 'trousers'
  const isSuit = product.category === 'suits'
  const candidate = isPants ? result.primaryPant : isSuit ? result.eu : result.size
  if (product.sizes.includes(candidate)) return candidate
  return product.sizes[Math.min(1, product.sizes.length - 1)] ?? product.sizes[0] ?? candidate
}
