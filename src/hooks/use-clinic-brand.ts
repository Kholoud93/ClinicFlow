import { useEffect } from 'react'
import { clinicBrand } from '../utils/clinic-brand.ts'

const storageKey = 'clinicflow-brand'

export function useClinicBrand(clinic?: { slug?: string; name?: string } | null) {
  const brand = clinicBrand(clinic)
  useEffect(() => {
    if (clinic === undefined) return
    const root = document.documentElement
    if (brand) {
      root.dataset.brand = brand
      localStorage.setItem(storageKey, brand)
      return
    }
    delete root.dataset.brand
    if (clinic) localStorage.removeItem(storageKey)
  }, [brand, clinic])
}
