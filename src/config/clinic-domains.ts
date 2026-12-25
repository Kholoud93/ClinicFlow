/** A clinic's own domain opens that clinic's booking page; staff sign in there under /login. */
const CLINIC_DOMAINS: Record<string, string> = {
  'doctorhamza.com': 'hamza-clinic',
}

/** The domain a clinic has moved to, or '' when it is served on Eyadix. */
export function domainForSlug(slug?: string | null): string {
  if (!slug) return ''
  return Object.entries(CLINIC_DOMAINS).find(([, value]) => value === slug)?.[0] ?? ''
}

/**
 * A clinic with its own domain never opens on Eyadix: its pages there go to the same page on
 * its domain (the booking site to the domain's home). Local development is left alone.
 * True when the browser is being sent away.
 */
export function sendToOwnDomain(slug?: string | null): boolean {
  if (typeof window === 'undefined') return false
  const domain = domainForSlug(slug)
  const host = window.location.hostname.toLowerCase()
  if (!domain || host.replace(/^www\./, '') === domain || host === 'localhost' || host === '127.0.0.1') return false
  const { pathname, search, hash } = window.location
  const path = pathname.startsWith('/book/') ? '/' : `${pathname}${search}${hash}`
  window.location.replace(`https://${domain}${path}`)
  return true
}

/** The clinic slug served on this host, or '' on Eyadix's own domain. */
export function clinicSlugForHost(host = typeof window === 'undefined' ? '' : window.location.hostname): string {
  return CLINIC_DOMAINS[host.toLowerCase().replace(/^www\./, '')] ?? ''
}
