/**
 * The digits of a phone number, for matching files by phone. Arabic-Indic (٠-٩) and
 * Persian (۰-۹) digits, as an Arabic keyboard types them, count as their Latin digits.
 */
export function phoneDigits(value) {
  return String(value ?? '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/\D/g, '')
}
