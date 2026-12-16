/** Makes typed text match literally inside a RegExp, so a search for "(" or ".*" can't break or slow the query. */
export function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const ARABIC_FORMS = ['اأإآٱ', 'يى', 'هة', 'ئؤء']
// The marks themselves, not \u escapes: MongoDB's regex engine doesn't read \u.
const MARKS = `[${String.fromCharCode(0x064B)}-${String.fromCharCode(0x0652)}${String.fromCharCode(0x0640)}]*`

/**
 * A search pattern for a typed name that also finds the other common spellings:
 * أحمد/احمد, إسلام/اسلام, هبة/هبه, علي/على, مسئول/مسؤول. Diacritics and tatweel in the text are skipped.
 */
export function looseNameRegExp(value) {
  const letters = [...String(value).replace(/[ً-ْـ]/g, '')]
  const source = letters.map((letter) => {
    const forms = ARABIC_FORMS.find((group) => group.includes(letter))
    return forms ? `[${forms}]` : escapeRegExp(letter)
  })
  return new RegExp(source.join(MARKS), 'i')
}
