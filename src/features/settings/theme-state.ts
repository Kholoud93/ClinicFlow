import { createContext } from 'react'
import type { ThemeMode } from '../../types/common.types.ts'

export type ThemeContextValue = {
  theme: ThemeMode
  setTheme: (theme: ThemeMode) => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)
