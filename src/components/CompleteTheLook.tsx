import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, ShoppingBag } from 'lucide-react'
import { formatVnd } from '../api'
import { useStore } from '../context/StoreContext'
import type { CategorySlug, Product } from '../types'
import { getProductVariantStock, pickFirstInStockSize } from '../utils/inventory'
import { computeSmartSize, getRecommendedProductSize, loadBodyMeasurements } from '../utils/sizing'
import { MediaPlaceholder } from './MediaBox'

const PAIRING_RULES: Record<CategorySlug, { cat: CategorySlug; role: string }[]> = {
  suits: [
    { cat: 'long-sleeve', role: 'Sơ mi / Len mặc trong' },
    { cat: 'trousers', role: 'Quần âu phối chuẩn' },
  ],
  outerwear: [
    { cat: 'long-sleeve', role: 'Lớp nền mặc trong' },
    { cat: 'trousers', role: 'Quần phối cùng' },
  ],
  'long-sleeve': [
    { cat: 'trousers', role: 'Quần phối chuẩn phom' },
    { cat: 'suits', role: 'Blazer hoàn thiện' },
  ],
  'short-sleeve': [
    { cat: 'trousers', role: 'Quần phối hằng ngày' },
    { cat: 'outerwear', role: 'Lớp khoác nhẹ' },
  ],
  trousers: [
    { cat: 'long-sleeve', role: 'Áo sơ mi / Len phối cùng' },
    { cat: 'suits', role: 'Blazer / Khoác ngoài' },
  ],
  shorts: [
    { cat: 'short-sleeve', role: 'Áo polo / Thun phối cùng' },
    { cat: 'outerwear', role: 'Lớp khoác nhẹ' },
  ],
}

function stableHash(str: string): number {
  let h = 0
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) - h + str.charCodeAt(i)) | 0
  }
  return Math.abs(h)
}

export function CompleteTheLook({
  currentProduct,
  currentColorName,
  currentSize,
  currentImage,
}: {
  currentProduct: Product
  currentColorName: string
  currentSize: string
  currentImage: string
}) {
  const { products, addToCart, notify } = useStore()
  const [chosenSizes, setChosenSizes] = useState<Record<string, string>>({})

  const savedBody = useMemo(() => loadBodyMeasurements(), [])
  const smartFit = useMemo(
    () => (savedBody.saved ? computeSmartSize(savedBody.height, savedBody.weight, savedBody.fitPref) : null),
    [savedBody],
  )

  const companions = useMemo(() => {
    const rules = PAIRING_RULES[currentProduct.category] ?? PAIRING_RULES['long-sleeve']
    const seed = stableHash(currentProduct.sku || currentProduct.id)
    const picked: { role: string; product: Product; colorName: string; image: string }[] = []
    const usedIds = new Set<string>([currentProduct.id])

    for (let idx = 0; idx < rules.length; idx++) {
      const rule = rules[idx]
      const pool = products.filter(
        (p) =>
          p.category === rule.cat &&
          !usedIds.has(p.id) &&
          p.stock > 0 &&
          p.colors.some((c) => Boolean(c.image)),
      )
      const fallbackPool = pool.length
        ? pool
        : products.filter((p) => p.category === rule.cat && !usedIds.has(p.id) && p.stock > 0)
      if (fallbackPool.length === 0) continue

      const prod = fallbackPool[(seed + idx * 3) % fallbackPool.length]
      usedIds.add(prod.id)
      const bestVar = prod.colors.find((c) => Boolean(c.image)) ?? prod.colors[0]
      picked.push({
        role: rule.role,
        product: prod,
        colorName: bestVar?.name ?? 'Mặc định',
        image: bestVar?.image || '',
      })
    }
    return picked
  }, [currentProduct, products])

  if (companions.length === 0) return null

  function getSizeForCompanion(prod: Product, colorName: string): string {
    if (chosenSizes[prod.id]) return chosenSizes[prod.id]
    const preferred = smartFit
      ? getRecommendedProductSize(prod, smartFit)
      : prod.sizes[Math.min(1, prod.sizes.length - 1)]
    return pickFirstInStockSize(prod, colorName, preferred)
  }

  const currentStock = getProductVariantStock(currentProduct, currentColorName, currentSize)
  const bundleTotal = currentProduct.price + companions.reduce((sum, c) => sum + c.product.price, 0)

  function handleAddFullOutfit() {
    let added = 0
    if (currentStock > 0 && addToCart(currentProduct.id, currentSize, currentColorName, currentImage, 1)) {
      added += 1
    }
    for (const c of companions) {
      const sz = getSizeForCompanion(c.product, c.colorName)
      if (getProductVariantStock(c.product, c.colorName, sz) > 0) {
        if (addToCart(c.product.id, sz, c.colorName, c.image, 1)) {
          added += 1
        }
      }
    }
    if (added > 0) {
      notify(`Đã thêm bộ phối (${added} sản phẩm) vào giỏ hàng.`, 'gold')
    }
  }

  return (
    <section style={{ marginTop: 72, paddingTop: 52, borderTop: '1px solid var(--line)' }}>
      <div className="section-head" style={{ marginBottom: 24 }}>
        <div>
          <span className="eyebrow">Gợi ý từ Stylist · Phối đồ đi kèm</span>
          <h2 className="section-title" style={{ marginTop: 4 }}>Hoàn thiện bộ trang phục</h2>
        </div>
        <button type="button" className="btn-lux sm" onClick={handleAddFullOutfit}>
          <ShoppingBag size={14} /> Thêm cả bộ ({companions.length + 1} món · {formatVnd(bundleTotal)})
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
        {/* Current Product Anchor Card */}
        <div
          className="panel-box"
          style={{
            padding: 16,
            display: 'grid',
            gridTemplateColumns: '76px 1fr',
            gap: 14,
            alignItems: 'center',
            background: 'var(--ivory-soft)',
          }}
        >
          {currentImage ? (
            <img src={currentImage} alt={currentProduct.name} style={{ width: 76, height: 100, objectFit: 'cover', borderRadius: 10 }} />
          ) : (
            <MediaPlaceholder compact style={{ width: 76, height: 100, borderRadius: 10 }} />
          )}
          <div style={{ minWidth: 0, display: 'grid', gap: 4 }}>
            <span className="eyebrow" style={{ color: 'var(--champagne-dark)', fontSize: 10.5 }}>Thiết kế đang xem</span>
            <strong style={{ fontSize: 15, lineHeight: 1.3 }}>{currentProduct.name}</strong>
            <span className="muted" style={{ fontSize: 12.5 }}>{currentColorName} · Cỡ {currentSize}</span>
            <strong className="num" style={{ fontSize: 14.5 }}>{formatVnd(currentProduct.price)}</strong>
          </div>
        </div>

        {/* Companion Garments */}
        {companions.map(({ role, product, colorName, image }) => {
          const selSize = getSizeForCompanion(product, colorName)
          const selStock = getProductVariantStock(product, colorName, selSize)
          return (
            <div
              key={product.id}
              className="panel-box"
              style={{
                padding: 16,
                display: 'grid',
                gridTemplateColumns: '76px 1fr',
                gap: 14,
                alignItems: 'center',
              }}
            >
              <Link to={`/product/${product.slug}`} style={{ display: 'block' }}>
                {image ? (
                  <img src={image} alt={product.name} style={{ width: 76, height: 100, objectFit: 'cover', borderRadius: 10 }} loading="lazy" />
                ) : (
                  <MediaPlaceholder compact style={{ width: 76, height: 100, borderRadius: 10 }} />
                )}
              </Link>
              <div style={{ minWidth: 0, display: 'grid', gap: 6 }}>
                <span className="eyebrow" style={{ color: 'var(--stone)', fontSize: 10.5 }}>{role}</span>
                <Link to={`/product/${product.slug}`} style={{ fontWeight: 600, fontSize: 14.5, lineHeight: 1.3 }}>
                  {product.name}
                </Link>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong className="num" style={{ fontSize: 14 }}>{formatVnd(product.price)}</strong>
                  <span className="muted" style={{ fontSize: 11.5 }}>{colorName}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {product.sizes.slice(0, 5).map((sz) => {
                      const st = getProductVariantStock(product, colorName, sz)
                      const soldOut = st <= 0
                      return (
                        <button
                          key={sz}
                          type="button"
                          disabled={soldOut}
                          onClick={() => setChosenSizes((prev) => ({ ...prev, [product.id]: sz }))}
                          className={`size-chip${selSize === sz ? ' active' : ''}`}
                          style={{
                            height: 26,
                            minWidth: 28,
                            padding: '0 6px',
                            fontSize: 11.5,
                            ...(soldOut ? { opacity: 0.35, textDecoration: 'line-through', cursor: 'not-allowed' } : {}),
                          }}
                        >
                          {sz}
                        </button>
                      )
                    })}
                  </div>
                  <button
                    type="button"
                    className="btn-lux outline sm"
                    disabled={selStock <= 0}
                    style={{ height: 28, padding: '0 10px', fontSize: 11.5 }}
                    onClick={() => addToCart(product.id, selSize, colorName, image, 1)}
                  >
                    <Plus size={12} /> Thêm
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
