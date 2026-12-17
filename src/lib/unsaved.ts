/**
 * Tracks typing in forms across the whole app, so leaving a page or closing a
 * popup with unsaved work can ask first. A form (or any element marked
 * data-dirty-scope) becomes dirty when someone types in it, and clean again
 * when it is submitted. Mark one data-no-unsaved to leave it out.
 */
const SCOPE = 'form, [data-dirty-scope]'

function scopeOf(target: EventTarget | null) {
  if (!(target instanceof Element)) return null
  if (target instanceof HTMLInputElement && (target.type === 'search' || target.type === 'file')) return null
  const scope = target.closest<HTMLElement>(SCOPE)
  if (!scope || scope.closest('[data-no-unsaved]')) return null
  return scope
}

let installed = false

export function installUnsavedTracking() {
  if (installed || typeof document === 'undefined') return
  installed = true
  document.addEventListener('input', (event) => {
    const scope = scopeOf(event.target)
    if (scope) scope.dataset.dirty = '1'
  }, true)
  document.addEventListener('submit', (event) => {
    if (event.target instanceof HTMLElement) delete event.target.dataset.dirty
  }, true)
  window.addEventListener('beforeunload', (event) => {
    if (hasUnsaved()) event.preventDefault()
  })
}

/** Whether there is unsaved typing on the page, or inside `root`. */
export function hasUnsaved(root: ParentNode = document) {
  return Boolean(root.querySelector('[data-dirty="1"]'))
}

/** Forgets unsaved typing, e.g. once the user chose to leave without saving. */
export function clearUnsaved(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('[data-dirty="1"]').forEach((element) => { delete element.dataset.dirty })
}

/** Marks a scope clean after its own save, for scopes that are not a <form>. */
export function markSaved(element: HTMLElement | null) {
  if (element) delete element.dataset.dirty
}
