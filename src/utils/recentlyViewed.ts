const RECENT_KEY = 'noire.recently_viewed.v1'
const MAX_RECENT = 12

export function getRecentlyViewedIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, MAX_RECENT)
  } catch {
    return []
  }
}

export function recordRecentlyViewed(productId: string): string[] {
  if (!productId) return getRecentlyViewedIds()
  const prev = getRecentlyViewedIds().filter((id) => id !== productId)
  const next = [productId, ...prev].slice(0, MAX_RECENT)
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    // ignore storage errors
  }
  return next
}
