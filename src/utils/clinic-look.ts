export type ClinicLook = 'standard' | 'elegant'

// Words that mark beauty, skin and laser work, in Arabic and English.
const beautyWords = /تجميل|جلدي|جلديه|جلدية|ليزر|بشر[ةه]|نضار|فيلر|بوتوكس|cosmetic|aesthetic|beauty|derma|laser|skin/i

/**
 * Beauty and dermatology clinics get the elegant type, every other clinic the
 * standard one. A clinic counts as a beauty clinic when most of its active
 * specialties are beauty, skin or laser work; its name decides only while it
 * has no specialties yet, so a polyclinic named "... and dermatology" stays standard.
 */
export function clinicLook(clinicName: string | undefined, specialties: Array<{ name: string; active?: boolean }> = []): ClinicLook {
  const names = specialties.filter((item) => item.active !== false).map((item) => item.name)
  if (!names.length) return clinicName && beautyWords.test(clinicName) ? 'elegant' : 'standard'
  const beauty = names.filter((name) => beautyWords.test(name)).length
  return beauty * 2 > names.length ? 'elegant' : 'standard'
}
