import type { Department } from '../../types/department.types.ts'
import type { SubscriptionDiscount } from '../../types/platform.types.ts'

/** Ready-made specialties the platform picks from when it adds a clinic, grouped for the checklist. */
export type SpecialtyGroup = { key: string; department: Department; items: string[] }

export const SPECIALTY_GROUPS: SpecialtyGroup[] = [
  { key: 'internal', department: 'general', items: ['internal', 'pediatrics', 'cardiology', 'gastro', 'diabetes', 'chest'] },
  { key: 'surgery', department: 'general', items: ['generalSurgery', 'orthopedics', 'ent', 'ophthalmology', 'urology', 'neurology'] },
  { key: 'women', department: 'general', items: ['gynecology', 'fertility'] },
  { key: 'dental', department: 'general', items: ['dentistry', 'orthodontics', 'implants', 'endodontics', 'cosmeticDentistry'] },
  { key: 'beauty', department: 'general', items: ['dermatology', 'laserHair', 'skinCare', 'fillers', 'bodyContouring'] },
  { key: 'services', department: 'general', items: ['physiotherapy', 'nutrition', 'radiology', 'lab'] },
  { key: 'psychiatry', department: 'psychiatry', items: ['adultPsychiatry', 'childPsychiatry', 'addiction', 'geriatricPsychiatry'] },
  { key: 'therapy', department: 'therapy', items: ['individualTherapy', 'familyTherapy', 'childTherapy', 'groupTherapy', 'assessment'] },
]

/**
 * Mental-health presets keep the English names clinics were already created
 * with, so editing an older clinic still shows them as ticked.
 */
export const FIXED_PRESET_NAMES: Record<string, string> = {
  adultPsychiatry: 'Adult Psychiatry',
  childPsychiatry: 'Child & Adolescent Psychiatry',
  addiction: 'Addiction Psychiatry',
  geriatricPsychiatry: 'Geriatric Psychiatry',
  individualTherapy: 'Individual Therapy',
  familyTherapy: 'Family & Couples Therapy',
  childTherapy: 'Child Therapy',
  groupTherapy: 'Group Therapy',
  assessment: 'Psychological Assessment',
}

/** Egypt's governorates, stored by their Arabic name. */
export const GOVERNORATES: Array<{ ar: string; en: string }> = [
  { ar: 'القاهرة', en: 'Cairo' },
  { ar: 'الجيزة', en: 'Giza' },
  { ar: 'الإسكندرية', en: 'Alexandria' },
  { ar: 'القليوبية', en: 'Qalyubia' },
  { ar: 'الشرقية', en: 'Sharqia' },
  { ar: 'الدقهلية', en: 'Dakahlia' },
  { ar: 'الغربية', en: 'Gharbia' },
  { ar: 'المنوفية', en: 'Monufia' },
  { ar: 'البحيرة', en: 'Beheira' },
  { ar: 'كفر الشيخ', en: 'Kafr El Sheikh' },
  { ar: 'دمياط', en: 'Damietta' },
  { ar: 'بورسعيد', en: 'Port Said' },
  { ar: 'الإسماعيلية', en: 'Ismailia' },
  { ar: 'السويس', en: 'Suez' },
  { ar: 'الفيوم', en: 'Faiyum' },
  { ar: 'بني سويف', en: 'Beni Suef' },
  { ar: 'المنيا', en: 'Minya' },
  { ar: 'أسيوط', en: 'Asyut' },
  { ar: 'سوهاج', en: 'Sohag' },
  { ar: 'قنا', en: 'Qena' },
  { ar: 'الأقصر', en: 'Luxor' },
  { ar: 'أسوان', en: 'Aswan' },
  { ar: 'البحر الأحمر', en: 'Red Sea' },
  { ar: 'الوادي الجديد', en: 'New Valley' },
  { ar: 'مطروح', en: 'Matrouh' },
  { ar: 'شمال سيناء', en: 'North Sinai' },
  { ar: 'جنوب سيناء', en: 'South Sinai' },
]

/** A password that is easy to read out over the phone: no 0/O or 1/l look-alikes. */
export function generatePassword(length = 10) {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'
  const values = new Uint32Array(length)
  crypto.getRandomValues(values)
  return Array.from(values, (value) => chars[value % chars.length]).join('')
}

/** An Egyptian mobile number as wa.me wants it (country code, digits only). */
export function whatsappNumber(phone: string) {
  const digits = phone.replace(/\D/g, '')
  if (digits.startsWith('0')) return `2${digits}`
  return digits
}

/** Shrinks an image to a square-ish logo of at most 256px and returns it as a data URL. */
export async function logoDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = reject
      img.src = url
    })
    const scale = Math.min(1, 256 / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
    const webp = canvas.toDataURL('image/webp', 0.9)
    return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** The date one billing cycle after `start` (YYYY-MM-DD). */
export function cycleEnd(start: string, plan: string) {
  const [year, month, day] = start.split('-').map(Number)
  if (!year || !month || !day) return ''
  const end = new Date(Date.UTC(year, month - 1, day))
  if (plan === 'monthly') end.setUTCMonth(end.getUTCMonth() + 1)
  else end.setUTCFullYear(end.getUTCFullYear() + 1)
  return end.toISOString().slice(0, 10)
}

/** What the first billing cycle and the ones after it cost under a discount (mirrors the API's cyclePrice). */
export function discountedPrices(fee: number, discount: SubscriptionDiscount) {
  const off = (value: number) => Math.round(value * (1 - (Number(discount.percent) || 0) / 100) * 100) / 100
  switch (discount.mode) {
    case 'first-percent': return { first: off(fee), later: fee }
    case 'every-percent': return { first: off(fee), later: off(fee) }
    case 'first-price': return { first: Number(discount.firstPrice) || 0, later: fee }
    default: return { first: fee, later: fee }
  }
}
