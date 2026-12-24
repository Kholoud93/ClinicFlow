/** A clinic's own domain opens that clinic's booking page; staff sign in there under /login. */
const CLINIC_DOMAINS: Record<string, string> = {
  'doctorhamza.com': 'hamza-clinic',
}

/** The clinic slug served on this host, or '' on Eyadix's own domain. */
export function clinicSlugForHost(host = typeof window === 'undefined' ? '' : window.location.hostname): string {
  return CLINIC_DOMAINS[host.toLowerCase().replace(/^www\./, '')] ?? ''
}
