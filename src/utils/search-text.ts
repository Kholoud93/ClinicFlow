/**
 * Folds text for searching: alef hamza forms (أ إ آ ٱ), hamza on a seat (ؤ ئ ء), ة/ه and ى/ي are treated
 * alike, diacritics and tatweel are dropped, and Arabic digits read as 0-9. So a
 * search for "اسلام" finds "إسلام", and "هبه" finds "هبة".
 */
export function foldText(text: string | null | undefined) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ؤئ]/g, 'ء')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/\s+/g, ' ')
    .trim()
}

/** Whether the text contains the search, folded the same way on both sides. */
export function matchesSearch(text: string | null | undefined, search: string | null | undefined) {
  const term = foldText(search)
  return !term || foldText(text).includes(term)
}
