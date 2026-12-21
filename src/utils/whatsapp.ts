/**
 * Digits for a wa.me link. Arabic-Indic and Persian digits count as Latin ones, and an
 * Egyptian mobile however it was typed (01012345678, 1012345678, +20…, 0020…) gets the
 * 20 country code, as the server's phoneDigits reads it.
 */
export function whatsappNumber(phone: string) {
  const digits = phone
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\D/g, '')
  if (/^(?:0020|20)1\d{9}$/.test(digits)) return `20${digits.slice(-10)}`
  if (/^01\d{9}$/.test(digits)) return `2${digits}`
  if (/^1[0125]\d{8}$/.test(digits)) return `20${digits}`
  return digits.replace(/^00/, '')
}

export function whatsappLink(phone: string, message: string) {
  const number = whatsappNumber(phone)
  if (number.length < 8) return null
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`
}
