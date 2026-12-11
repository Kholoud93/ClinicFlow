// Extra tools a clinic can switch on for its specialty.
export const SPECIALTY_TOOLS = ['dental', 'photos', 'growth', 'vitals', 'pregnancy', 'surgery', 'body', 'eye', 'laser', 'physio']

// Tools whose records are kept as tool entries (one shape per tool and kind).
// Growth keeps its measurements in their own collection; its vaccinations are tool entries.
export const ENTRY_TOOLS = ['growth', 'vitals', 'pregnancy', 'surgery', 'body', 'eye', 'laser', 'physio']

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
