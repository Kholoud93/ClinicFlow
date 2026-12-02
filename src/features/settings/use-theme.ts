import { useContext } from 'react'
import { ThemeContext } from './theme-state.ts'

export function useTheme() {
  const value = useContext(ThemeContext)
  if (!value) {
    throw new Error('ThemeProvider is missing')
  }
  return value
}
