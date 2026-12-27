import { normalizeVi } from './db.js'

export const FREE_SHIP_THRESHOLD = 2_000_000

const CENTRAL_NEAR_PROVINCES = new Set([
  'da nang',
  'tp. da nang',
  'quang nam',
  'binh dinh',
  'thua thien hue',
  'hue',
  'tp. hue',
  'phu yen',
  'khanh hoa',
  'kon tum',
  'gia lai',
  'quang tri',
  'quang binh',
  'dak lak',
])

const MAJOR_HUB_PROVINCES = new Set([
  'tp. ho chi minh',
  'ho chi minh',
  'ha noi',
  'tp. ha noi',
  'hai phong',
  'tp. hai phong',
  'can tho',
  'tp. can tho',
  'binh duong',
  'dong nai',
  'ba ria - vung tau',
  'bac ninh',
  'hung yen',
])

function resolveZoneFromQuangNgai(city, district = '') {
  const normCity = normalizeVi(city)
  const normDistrict = normalizeVi(district)

  if (!normCity || normCity.includes('quang ngai')) {
    const isCityCenter = !normDistrict || normDistrict.includes('quang ngai') || normDistrict.includes('le hong phong') || normDistrict.includes('tran phu') || normDistrict.includes('nghia lo')
    if (isCityCenter) {
      return {
        baseFee: 18_000,
        zoneLabel: 'Nội thành TP. Quảng Ngãi',
        estimatedDays: 'Giao nhanh 2H – trong ngày',
        carrier: 'NOIRÉ Express Quảng Ngãi',
      }
    }
    return {
      baseFee: 24_000,
      zoneLabel: 'Nội tỉnh Quảng Ngãi',
      estimatedDays: '1 ngày làm việc',
      carrier: 'GHN / GHTK Nội tỉnh',
    }
  }

  if (CENTRAL_NEAR_PROVINCES.has(normCity)) {
    return {
      baseFee: 32_000,
      zoneLabel: 'Khu vực Miền Trung & Tây Nguyên',
      estimatedDays: '1 – 2 ngày làm việc',
      carrier: 'Giao Hàng Nhanh (GHN)',
    }
  }

  if (MAJOR_HUB_PROVINCES.has(normCity)) {
    return {
      baseFee: 38_000,
      zoneLabel: 'Tuyến đô thị trọng điểm',
      estimatedDays: '2 – 3 ngày làm việc',
      carrier: 'Giao Hàng Nhanh (GHN)',
    }
  }

  return {
    baseFee: 48_000,
    zoneLabel: 'Tuyến liên tỉnh toàn quốc',
    estimatedDays: '3 – 4 ngày làm việc',
    carrier: 'Giao Hàng Tiết Kiệm (GHTK)',
  }
}

async function fetchLiveGhtkFee({ city, district, subtotal, weightGrams }) {
  const token = process.env.GHTK_TOKEN?.trim()
  if (!token || process.env.NOIRE_SHIPPING_MODE === 'offline') return null

  const params = new URLSearchParams({
    pick_province: 'Quảng Ngãi',
    pick_district: 'Thành phố Quảng Ngãi',
    province: String(city || 'Quảng Ngãi'),
    district: String(district || city || 'Thành phố Quảng Ngãi'),
    weight: String(Math.max(300, Math.round(weightGrams))),
    value: String(Math.max(0, Math.round(subtotal))),
    transport: 'road',
  })

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 4500)
  try {
    const res = await fetch(`https://services.giaohangtietkiem.vn/services/shipment/fee?${params.toString()}`, {
      headers: { Token: token },
      signal: controller.signal,
    })
    if (!res.ok) return null
    const data = await res.json()
    if (!data?.success || !data?.fee || !Number.isFinite(Number(data.fee.fee))) return null
    return {
      baseFee: Math.max(0, Math.round(Number(data.fee.fee))),
      carrier: 'Giao Hàng Tiết Kiệm (GHTK · Live)',
      source: 'ghtk',
    }
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

export async function calculateShippingQuote({
  city = 'Quảng Ngãi',
  district = '',
  subtotal = 0,
  itemCount = 1,
}) {
  const safeSubtotal = Math.max(0, Math.round(Number(subtotal) || 0))
  const safeItems = Math.max(1, Math.trunc(Number(itemCount) || 1))
  const weightGrams = safeItems * 450
  const zone = resolveZoneFromQuangNgai(city, district)

  let baseFee = zone.baseFee
  let carrier = zone.carrier
  let source = 'zone-table'

  // Weight surcharge beyond 1.2kg (3+ garments) when using zone table
  const extraKg = Math.max(0, Math.ceil((weightGrams - 1200) / 1000))
  baseFee += extraKg * 5000

  const liveGhtk = await fetchLiveGhtkFee({ city, district, subtotal: safeSubtotal, weightGrams })
  if (liveGhtk) {
    baseFee = liveGhtk.baseFee
    carrier = liveGhtk.carrier
    source = liveGhtk.source
  }

  const freeShipApplied = safeSubtotal >= FREE_SHIP_THRESHOLD || safeSubtotal === 0
  const fee = freeShipApplied ? 0 : baseFee

  return {
    fee,
    baseFee,
    freeShipApplied,
    freeShipThreshold: FREE_SHIP_THRESHOLD,
    carrier,
    zoneLabel: zone.zoneLabel,
    estimatedDays: zone.estimatedDays,
    weightGrams,
    source,
  }
}
