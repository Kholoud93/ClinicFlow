/** Makes typed text match literally inside a RegExp, so a search for "(" or ".*" can't break or slow the query. */
export function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
