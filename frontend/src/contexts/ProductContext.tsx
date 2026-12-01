import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

interface ProductContextValue {
  selectedProductId: number | undefined
  setSelectedProductId: (id: number | undefined) => void
}

const ProductContext = createContext<ProductContextValue | null>(null)

export function ProductProvider({ children }: { children: React.ReactNode }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()

  const urlProductId = searchParams.get('productId')
    ? Number(searchParams.get('productId'))
    : undefined

  const [selectedProductId, setSelectedProductIdState] = useState<number | undefined>(urlProductId)

  // Keep state synced when URL query param changes (e.g. from page-level selectors or links)
  useEffect(() => {
    const onRunDetail = /^\/runs\/\d+/.test(location.pathname)
    if (!onRunDetail) {
      setSelectedProductIdState(urlProductId)
    }
  }, [urlProductId, location.pathname])

  const setSelectedProductId = useCallback(
    (id: number | undefined) => {
      setSelectedProductIdState(id)

      // If currently on a specific Run execution page, navigate to /runs with the new product filter
      if (/^\/runs\/\d+/.test(location.pathname)) {
        navigate(id !== undefined ? `/runs?productId=${id}` : '/runs')
        return
      }

      const next = new URLSearchParams(searchParams)
      if (id !== undefined) {
        next.set('productId', String(id))
      } else {
        next.delete('productId')
      }
      // Clear planId when switching product on /plans so the first plan of the new product is auto-selected
      if (location.pathname === '/plans') {
        next.delete('planId')
      }
      setSearchParams(next)
    },
    [location.pathname, navigate, searchParams, setSearchParams],
  )

  return (
    <ProductContext.Provider value={{ selectedProductId, setSelectedProductId }}>
      {children}
    </ProductContext.Provider>
  )
}

export function useSelectedProduct() {
  const ctx = useContext(ProductContext)
  if (!ctx) {
    throw new Error('useSelectedProduct must be used within a ProductProvider')
  }
  return ctx
}
