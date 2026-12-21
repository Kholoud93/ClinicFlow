/**
 * The key a phone number is matched by (Patient.phoneDigits, the online booking lock,
 * search). Arabic-Indic (٠-٩) and Persian (۰-۹) digits, as an Arabic keyboard types
 * them, count as their Latin digits. An Egyptian mobile however it was typed
 * (01012345678, +201012345678, 00201012345678, 1012345678) is 01012345678, as the
 * patient import stores it, so one person never ends up with two files.
 */
export function phoneDigits(value) {
  const digits = String(value ?? '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/\D/g, '')
  if (/^(?:0020|20)1\d{9}$/.test(digits)) return `0${digits.slice(-10)}`
  if (/^1[0125]\d{8}$/.test(digits)) return `0${digits}`
  return digits
}
