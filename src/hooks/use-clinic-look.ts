import { useEffect } from 'react'
import type { ClinicLook } from '../utils/clinic-look.ts'

/** Sets the clinic's type on the page while this screen is open. */
export function useClinicLook(look: ClinicLook) {
  useEffect(() => {
    const root = document.documentElement
    if (look === 'elegant') root.dataset.look = 'elegant'
    else delete root.dataset.look
    return () => {
      delete root.dataset.look
    }
  }, [look])
}
