import { useContext } from 'react'
import { AuthContext } from './auth-state.ts'

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) {
    throw new Error('AuthProvider is missing')
  }
  return value
}
