import { useRef, type PointerEvent } from 'react'

export function useTilt<T extends HTMLElement>() {
  const ref = useRef<T>(null)

  function onPointerMove(event: PointerEvent<T>) {
    const el = ref.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const rect = el.getBoundingClientRect()
    const px = (event.clientX - rect.left) / rect.width - 0.5
    const py = (event.clientY - rect.top) / rect.height - 0.5
    el.style.setProperty('--ry', `${(px * 12).toFixed(2)}deg`)
    el.style.setProperty('--rx', `${(-py * 9).toFixed(2)}deg`)
  }

  function onPointerLeave() {
    const el = ref.current
    if (!el) return
    el.style.setProperty('--ry', '0deg')
    el.style.setProperty('--rx', '0deg')
  }

  return { ref, onPointerMove, onPointerLeave }
}
