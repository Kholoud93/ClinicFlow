// Extra tools a clinic can switch on for its specialty.
export const SPECIALTY_TOOLS = ['dental', 'photos', 'growth', 'vitals', 'heart', 'neuro', 'pregnancy', 'surgery', 'body', 'eye', 'laser', 'physio', 'nutrition']

// Tools whose records are kept as tool entries (one shape per tool and kind).
// Growth keeps its measurements in their own collection; its vaccinations are tool entries.
export const ENTRY_TOOLS = ['growth', 'vitals', 'heart', 'neuro', 'pregnancy', 'surgery', 'body', 'eye', 'laser', 'physio', 'nutrition']

// What a tooth needs or has had. A tooth with no entry is healthy.
export const TOOTH_STATUSES = ['caries', 'filled', 'crown', 'root-canal', 'implant', 'bridge', 'missing', 'extract']

// FDI numbers: permanent teeth 11–18 … 41–48, baby teeth 51–55 … 81–85.
export function isToothNumber(tooth) {
  const quadrant = Math.floor(tooth / 10)
  const position = tooth % 10
  if (quadrant >= 1 && quadrant <= 4) return position >= 1 && position <= 8
  if (quadrant >= 5 && quadrant <= 8) return position >= 1 && position <= 5
  return false
}

export const PHOTO_STAGES = ['before', 'progress', 'after']
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const PHOTO_MAX_BYTES = 3 * 1024 * 1024

// The usual checks of a pregnancy and the weeks they are done in (kept in step with PregnancyCard.tsx).
export const PREGNANCY_MILESTONES = [
  { key: 'dating', from: 6, to: 10 },
  { key: 'firstLabs', from: 8, to: 13 },
  { key: 'nt', from: 11, to: 14 },
  { key: 'anomaly', from: 18, to: 22 },
  { key: 'glucose', from: 24, to: 28 },
  { key: 'antiD', from: 28, to: 29, rhNegativeOnly: true },
  { key: 'tetanus', from: 27, to: 36 },
  { key: 'growth', from: 32, to: 34 },
  { key: 'gbs', from: 36, to: 37 },
]
