import { createContext } from 'react'
import type { SessionUser } from '../../types/common.types.ts'

export type AuthContextValue = {
  session: SessionUser | null
  login: (user: SessionUser) => void
  updateSession: (patch: Partial<Pick<SessionUser, 'name' | 'token' | 'photo'>>) => void
  logout: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
