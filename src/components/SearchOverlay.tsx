import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { apiRequest, formatVnd } from '../api'
import { useStore } from '../context/StoreContext'
import type { Product } from '../types'
import { useFocusTrap } from '../utils/useFocusTrap'
import { MediaPlaceholder } from './MediaBox'

export function SearchOverlay() {
  const { searchOpen, setSearchOpen, products } = useStore()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Product[]>([])
  const overlayRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  useFocusTrap(overlayRef, searchOpen)

  useEffect(() => {
    if (!searchOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.setTimeout(() => inputRef.current?.focus(), 60)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSearchOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [searchOpen, setSearchOpen])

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
          ref={overlayRef}
          role="dialog"
          aria-modal="true"
          aria-label="Tìm kiếm sản phẩm"
          className="search-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSearchOpen(false)
          }}
        >
          <div className="search-box-wrap">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
              <span className="eyebrow" style={{ color: 'var(--champagne)' }}>Tìm kiếm tại NOIRÉ Atelier</span>
              <button type="button" className="icon-action" onClick={() => setSearchOpen(false)} aria-label="Đóng tìm kiếm">
                <X size={24} />
              </button>
            </div>

            <label htmlFor="global-search-input" className="sr-only" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden' }}>
              Tìm kiếm trang phục
            </label>
            <input
              id="global-search-input"
              ref={inputRef}
              className="search-input-big"
              placeholder="Gõ có dấu hoặc không dấu: ao thun, quan dui, blazer..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />

            <div style={{ marginTop: 32 }}>
              <div className="eyebrow" style={{ color: 'rgba(245,242,236,0.72)', marginBottom: 18 }}>
                {query.trim() ? `Tìm thấy ${results.length} thiết kế phù hợp` : 'Gợi ý nổi bật'}
              </div>

              {results.length === 0 ? (
                <p style={{ color: 'rgba(245,242,236,0.72)' }}>Không tìm thấy sản phẩm nào khớp với &ldquo;{query}&rdquo;.</p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 18 }}>
                  {results.slice(0, 12).map((p) => (
                    <Link
                      key={p.id}
                      to={`/product/${p.slug}`}
                      onClick={() => setSearchOpen(false)}
                      style={{ display: 'grid', gap: 8 }}
                    >
                      <div style={{ aspectRatio: '3 / 4', overflow: 'hidden', borderRadius: 10, background: '#1e1e1e' }}>
                        {p.colors[0]?.image || p.images[0] ? (
                          <img src={p.colors[0]?.image || p.images[0]} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top' }} />
                        ) : (
                          <MediaPlaceholder dark />
                        )}
                      </div>
                      <span className="serif" style={{ fontSize: 16, color: '#fff', lineHeight: 1.25 }}>{p.name}</span>
                      <span className="num" style={{ fontSize: 13.5, color: 'var(--champagne)' }}>{formatVnd(p.price)}</span>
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
