/** Digits for a wa.me link; local Egyptian numbers (01xxxxxxxxx) get the 20 country code. */
export function whatsappNumber(phone: string) {
  const digits = phone.replace(/\D/g, '')
  if (/^01\d{9}$/.test(digits)) return `2${digits}`
  return digits.replace(/^00/, '')
}

export function whatsappLink(phone: string, message: string) {
  const number = whatsappNumber(phone)
  if (number.length < 8) return null
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`
}
