import { useEffect } from 'react'
import { clinicSlugForHost, sendToOwnDomain } from '../config/clinic-domains.ts'
import { clinicBrand } from '../utils/clinic-brand.ts'

const storageKey = 'clinicflow-brand'

// The app installed while signed in to the clinic carries its own name and logo.
function setInstallLinks(brand: string | null) {
  const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
  const touchIcon = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')
  // The booking site, on its /book/ link or at the root of the clinic's own domain.
  const site = window.location.pathname.startsWith('/book/') || (window.location.pathname === '/' && Boolean(clinicSlugForHost()))
  manifest?.setAttribute('href', brand === 'gold' ? `/brand/hamza-${site ? 'site' : 'app'}.webmanifest` : '/manifest.webmanifest')
  touchIcon?.setAttribute('href', brand === 'gold' ? '/brand/hamza-apple-touch-icon-v2.png' : '/apple-touch-icon.png')
  // An iPhone names the home-screen app from this, not from the manifest.
  document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', brand === 'gold' ? 'Dr Hamza' : 'Eyadix')
}

export function useClinicBrand(clinic?: { slug?: string; name?: string } | null) {
  const brand = clinicBrand(clinic)
  useEffect(() => {
    if (clinic === undefined) return
    // A clinic on its own domain is only opened there.
    if (sendToOwnDomain(clinic?.slug)) return
    const root = document.documentElement
    if (brand) {
      root.dataset.brand = brand
      localStorage.setItem(storageKey, brand)
      setInstallLinks(brand)
      return
    }
    delete root.dataset.brand
    setInstallLinks(null)
    if (clinic) localStorage.removeItem(storageKey)
  }, [brand, clinic])
}
