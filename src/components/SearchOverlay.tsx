import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { apiRequest, formatVnd } from '../api'
import { useStore } from '../context/StoreContext'
import type { Product } from '../types'

export function SearchOverlay() {
  const { searchOpen, setSearchOpen, products } = useStore()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Product[]>([])

  useEffect(() => {
    if (!searchOpen) return
    const q = query.trim()
    if (!q) {
      setResults(products.slice(0, 4))
      return
    }
    const t = window.setTimeout(() => {
      apiRequest<Product[]>(`/api/products?search=${encodeURIComponent(q)}`)
        .then(setResults)
        .catch(() => setResults([]))
    }, 200)
    return () => window.clearTimeout(t)
  }, [query, searchOpen, products])

  return (
    <AnimatePresence>
      {searchOpen && (
        <motion.div
          className="search-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24 }}
        >
          <div className="search-box-wrap">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
              <span className="eyebrow" style={{ color: 'var(--champagne)' }}>Tìm kiếm tại NOIRÉ Atelier</span>
              <button type="button" className="icon-action" onClick={() => setSearchOpen(false)} aria-label="Đóng tìm kiếm">
                <X size={24} />
              </button>
            </div>

            <input
              autoFocus
              className="search-input-big"
              placeholder="Tìm áo măng tô, blazer, cashmere, tuxedo..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />

            <div style={{ marginTop: 36 }}>
              <div className="eyebrow" style={{ color: 'rgba(245,242,236,0.55)', marginBottom: 18 }}>
                {query.trim() ? `Kết quả từ máy chủ (${results.length})` : 'Gợi ý nổi bật'}
              </div>

              {results.length === 0 ? (
                <p style={{ color: 'var(--stone)' }}>Không tìm thấy sản phẩm nào khớp với &ldquo;{query}&rdquo;.</p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 18 }}>
                  {results.map((p) => (
                    <Link
                      key={p.id}
                      to={`/product/${p.slug}`}
                      onClick={() => setSearchOpen(false)}
                      style={{ display: 'grid', gap: 8 }}
                    >
                      <div style={{ aspectRatio: '3 / 4', overflow: 'hidden', borderRadius: 12, background: '#1e1e1e' }}>
                        <img src={p.colors[0]?.image ?? p.images[0]} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top' }} />
                      </div>
                      <span className="serif" style={{ fontSize: 18, color: '#fff', lineHeight: 1.2 }}>{p.name}</span>
                      <span className="num" style={{ fontSize: 13, color: 'var(--champagne)' }}>{formatVnd(p.price)}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
