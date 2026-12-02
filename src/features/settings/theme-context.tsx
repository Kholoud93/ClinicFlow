import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { ThemeMode } from '../../types/common.types.ts'
import { ThemeContext, type ThemeContextValue } from './theme-state.ts'

const storageKey = 'clinicflow-theme'

function readTheme(): ThemeMode {
  return localStorage.getItem(storageKey) === 'dark' ? 'dark' : 'light'
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => readTheme())

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem(storageKey, theme)
  }, [theme])

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      setTheme: setThemeState,
    }),
    [theme],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
