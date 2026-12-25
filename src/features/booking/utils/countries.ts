/** Countries for the booking site's phone key and nationality: ISO code, dialing code, names. */
export type Country = { code: string; dial: string; ar: string; en: string }

export const COUNTRIES: Country[] = [
  { code: 'EG', dial: '20', ar: 'مصر', en: 'Egypt' },
  { code: 'SA', dial: '966', ar: 'السعودية', en: 'Saudi Arabia' },
  { code: 'AE', dial: '971', ar: 'الإمارات', en: 'United Arab Emirates' },
  { code: 'KW', dial: '965', ar: 'الكويت', en: 'Kuwait' },
  { code: 'QA', dial: '974', ar: 'قطر', en: 'Qatar' },
  { code: 'BH', dial: '973', ar: 'البحرين', en: 'Bahrain' },
  { code: 'OM', dial: '968', ar: 'عُمان', en: 'Oman' },
  { code: 'JO', dial: '962', ar: 'الأردن', en: 'Jordan' },
  { code: 'LB', dial: '961', ar: 'لبنان', en: 'Lebanon' },
  { code: 'SY', dial: '963', ar: 'سوريا', en: 'Syria' },
  { code: 'PS', dial: '970', ar: 'فلسطين', en: 'Palestine' },
  { code: 'IQ', dial: '964', ar: 'العراق', en: 'Iraq' },
  { code: 'YE', dial: '967', ar: 'اليمن', en: 'Yemen' },
  { code: 'SD', dial: '249', ar: 'السودان', en: 'Sudan' },
  { code: 'SS', dial: '211', ar: 'جنوب السودان', en: 'South Sudan' },
  { code: 'LY', dial: '218', ar: 'ليبيا', en: 'Libya' },
  { code: 'TN', dial: '216', ar: 'تونس', en: 'Tunisia' },
  { code: 'DZ', dial: '213', ar: 'الجزائر', en: 'Algeria' },
  { code: 'MA', dial: '212', ar: 'المغرب', en: 'Morocco' },
  { code: 'MR', dial: '222', ar: 'موريتانيا', en: 'Mauritania' },
  { code: 'SO', dial: '252', ar: 'الصومال', en: 'Somalia' },
  { code: 'DJ', dial: '253', ar: 'جيبوتي', en: 'Djibouti' },
  { code: 'KM', dial: '269', ar: 'جزر القمر', en: 'Comoros' },
  { code: 'ER', dial: '291', ar: 'إريتريا', en: 'Eritrea' },
  { code: 'ET', dial: '251', ar: 'إثيوبيا', en: 'Ethiopia' },
  { code: 'TD', dial: '235', ar: 'تشاد', en: 'Chad' },
  { code: 'NG', dial: '234', ar: 'نيجيريا', en: 'Nigeria' },
  { code: 'KE', dial: '254', ar: 'كينيا', en: 'Kenya' },
  { code: 'UG', dial: '256', ar: 'أوغندا', en: 'Uganda' },
  { code: 'ZA', dial: '27', ar: 'جنوب أفريقيا', en: 'South Africa' },
  { code: 'TR', dial: '90', ar: 'تركيا', en: 'Turkey' },
  { code: 'IR', dial: '98', ar: 'إيران', en: 'Iran' },
  { code: 'AF', dial: '93', ar: 'أفغانستان', en: 'Afghanistan' },
  { code: 'PK', dial: '92', ar: 'باكستان', en: 'Pakistan' },
  { code: 'IN', dial: '91', ar: 'الهند', en: 'India' },
  { code: 'BD', dial: '880', ar: 'بنغلاديش', en: 'Bangladesh' },
  { code: 'ID', dial: '62', ar: 'إندونيسيا', en: 'Indonesia' },
  { code: 'MY', dial: '60', ar: 'ماليزيا', en: 'Malaysia' },
  { code: 'SG', dial: '65', ar: 'سنغافورة', en: 'Singapore' },
  { code: 'PH', dial: '63', ar: 'الفلبين', en: 'Philippines' },
  { code: 'TH', dial: '66', ar: 'تايلاند', en: 'Thailand' },
  { code: 'CN', dial: '86', ar: 'الصين', en: 'China' },
  { code: 'JP', dial: '81', ar: 'اليابان', en: 'Japan' },
  { code: 'KR', dial: '82', ar: 'كوريا الجنوبية', en: 'South Korea' },
  { code: 'GB', dial: '44', ar: 'المملكة المتحدة', en: 'United Kingdom' },
  { code: 'IE', dial: '353', ar: 'أيرلندا', en: 'Ireland' },
  { code: 'DE', dial: '49', ar: 'ألمانيا', en: 'Germany' },
  { code: 'FR', dial: '33', ar: 'فرنسا', en: 'France' },
  { code: 'IT', dial: '39', ar: 'إيطاليا', en: 'Italy' },
  { code: 'ES', dial: '34', ar: 'إسبانيا', en: 'Spain' },
  { code: 'PT', dial: '351', ar: 'البرتغال', en: 'Portugal' },
  { code: 'NL', dial: '31', ar: 'هولندا', en: 'Netherlands' },
  { code: 'BE', dial: '32', ar: 'بلجيكا', en: 'Belgium' },
  { code: 'CH', dial: '41', ar: 'سويسرا', en: 'Switzerland' },
  { code: 'AT', dial: '43', ar: 'النمسا', en: 'Austria' },
  { code: 'SE', dial: '46', ar: 'السويد', en: 'Sweden' },
  { code: 'NO', dial: '47', ar: 'النرويج', en: 'Norway' },
  { code: 'DK', dial: '45', ar: 'الدنمارك', en: 'Denmark' },
  { code: 'FI', dial: '358', ar: 'فنلندا', en: 'Finland' },
  { code: 'PL', dial: '48', ar: 'بولندا', en: 'Poland' },
  { code: 'RO', dial: '40', ar: 'رومانيا', en: 'Romania' },
  { code: 'GR', dial: '30', ar: 'اليونان', en: 'Greece' },
  { code: 'CY', dial: '357', ar: 'قبرص', en: 'Cyprus' },
  { code: 'RU', dial: '7', ar: 'روسيا', en: 'Russia' },
  { code: 'UA', dial: '380', ar: 'أوكرانيا', en: 'Ukraine' },
  { code: 'US', dial: '1', ar: 'الولايات المتحدة', en: 'United States' },
  { code: 'CA', dial: '1', ar: 'كندا', en: 'Canada' },
  { code: 'MX', dial: '52', ar: 'المكسيك', en: 'Mexico' },
  { code: 'BR', dial: '55', ar: 'البرازيل', en: 'Brazil' },
  { code: 'AR', dial: '54', ar: 'الأرجنتين', en: 'Argentina' },
  { code: 'AU', dial: '61', ar: 'أستراليا', en: 'Australia' },
  { code: 'NZ', dial: '64', ar: 'نيوزيلندا', en: 'New Zealand' },
]

export const EGYPT = 'EG'

export const countryByCode = (code?: string) => COUNTRIES.find((item) => item.code === code)

/** The country's flag, drawn from its two letters. */
export const flagOf = (code: string) => String.fromCodePoint(...[...code.toUpperCase()].map((letter) => 0x1f1e6 + letter.charCodeAt(0) - 65))

/** The number with its country key; an Egyptian number stays as Egyptians write it (01…). */
export function fullPhone(phone: string, countryCode?: string) {
  const country = countryByCode(countryCode)
  const typed = phone.trim()
  if (!country || /^(\+|00)/.test(typed)) return typed
  const local = typed.replace(/\D/g, '').replace(/^0+/, '')
  return country.code === EGYPT ? `0${local}` : `+${country.dial}${local}`
}

/** What the patient's file says for this nationality. */
export function nationalityText(code: string | undefined, language: string) {
  const country = countryByCode(code)
  if (!country) return ''
  if (country.code === EGYPT) return language === 'ar' ? 'مصري' : 'Egyptian'
  return language === 'ar' ? country.ar : country.en
}
