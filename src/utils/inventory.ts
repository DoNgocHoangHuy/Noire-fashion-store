import type { Product } from '../types'

export function getProductVariantStock(product: Product, colorName: string, size: string): number {
  const variant = product.colors.find((c) => c.name === colorName) ?? product.colors[0]
  if (variant?.sizeStocks && typeof variant.sizeStocks === 'object') {
    const val = variant.sizeStocks[size]
    if (typeof val === 'number' && Number.isFinite(val)) return Math.max(0, val)
    return 0
  }
  return Math.max(0, product.stock)
}

export function getColorTotalStock(product: Product, colorName: string): number {
  const variant = product.colors.find((c) => c.name === colorName)
  if (!variant?.sizeStocks) return Math.max(0, product.stock)
  return product.sizes.reduce((sum, sz) => sum + Math.max(0, Number(variant.sizeStocks?.[sz] ?? 0)), 0)
}

export function pickFirstInStockSize(product: Product, colorName: string, preferred?: string): string {
  if (preferred && product.sizes.includes(preferred) && getProductVariantStock(product, colorName, preferred) > 0) {
    return preferred
  }
  const available = product.sizes.find((sz) => getProductVariantStock(product, colorName, sz) > 0)
  return available ?? preferred ?? product.sizes[0] ?? 'M'
}
