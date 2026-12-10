import { useEffect } from 'react'
import { clinicBrand, type ClinicBrand } from '../utils/clinic-brand.ts'

export function useClinicBrand(clinic?: { slug?: string; name?: string } | null) {
  const brand: ClinicBrand | null = clinicBrand(clinic)
  useEffect(() => {
    const root = document.documentElement
    if (brand) root.dataset.brand = brand
    else delete root.dataset.brand
    return () => {
      delete root.dataset.brand
    }
  }, [brand])
}
