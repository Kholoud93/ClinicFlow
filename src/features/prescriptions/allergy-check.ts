/** The allergies written on a patient's file, one per item ("Penicillin، سلفا" → two). */
export function allergyList(text: string) {
  return text
    .split(/[,،;؛\n/]+/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 3)
}

const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, ' ').trim()

// Common drug groups, so an allergy written as the group also catches its members
// (including brand names sold in Egypt). The list is a safety net, not a complete reference.
const GROUPS: { names: string[]; members: string[] }[] = [
  {
    names: ['penicillin', 'بنسلين', 'بنيسيلين', 'بنسيلين'],
    members: ['penicillin', 'amoxicillin', 'amoxycillin', 'ampicillin', 'flucloxacillin', 'piperacillin', 'augmentin', 'amoxil', 'hibiotic', 'megamox', 'curam', 'e-mox', 'emox', 'unasyn', 'sulbin', 'flumox', 'ampiclox', 'tazocin'],
  },
  {
    names: ['sulfa', 'sulpha', 'سلفا', 'sulfonamide'],
    members: ['sulfamethoxazole', 'sulphamethoxazole', 'co-trimoxazole', 'cotrimoxazole', 'septrin', 'bactrim', 'sulfasalazine', 'salazopyrin'],
  },
  {
    names: ['nsaid', 'nsaids', 'مسكنات غير ستيرويدية', 'aspirin', 'أسبرين', 'اسبرين'],
    members: ['aspirin', 'aspocid', 'ibuprofen', 'brufen', 'diclofenac', 'cataflam', 'voltaren', 'naproxen', 'ketoprofen', 'ketofan', 'meloxicam', 'mobic', 'piroxicam', 'feldene'],
  },
]

/** The allergy a drug name runs into, or null. Matches the allergy itself or a member of its drug group. */
export function allergyHit(drugName: string, allergies: string[]) {
  const drug = normalize(drugName)
  if (drug.length < 3) return null
  for (const allergy of allergies) {
    const written = normalize(allergy)
    if (drug.includes(written) || written.includes(drug)) return allergy
    const group = GROUPS.find((item) => item.names.some((name) => written.includes(name)) || item.members.some((member) => written.includes(member)))
    if (group?.members.some((member) => drug.includes(member))) return allergy
  }
  return null
}
