export type ClinicBrand = 'gold'

const goldClinic = /hamza|حمزة|حمزه/i

export function clinicBrand(clinic?: { slug?: string; name?: string } | null): ClinicBrand | null {
  if (!clinic) return null
  if (goldClinic.test(clinic.slug ?? '') || goldClinic.test(clinic.name ?? '')) return 'gold'
  return null
}
