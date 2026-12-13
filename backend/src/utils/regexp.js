/** Makes typed text match literally inside a RegExp, so a search for "(" or ".*" can't break or slow the query. */
export function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const ARABIC_FORMS = ['اأإآ', 'يى', 'هة']
const MARKS = '[\\u064B-\\u0652\\u0640]*'

/**
 * A search pattern for a typed name that also finds the other common spellings:
 * أحمد/احمد, هبة/هبه, علي/على. Diacritics and tatweel in the text are skipped.
 */
export function looseNameRegExp(value) {
  const letters = [...String(value).replace(/[ً-ْـ]/g, '')]
  const source = letters.map((letter) => {
    const forms = ARABIC_FORMS.find((group) => group.includes(letter))
    return forms ? `[${forms}]` : escapeRegExp(letter)
  })
  return new RegExp(source.join(MARKS), 'i')
}
