import { createContext } from 'react'
import type { SessionUser } from '../../types/common.types.ts'

export type AuthContextValue = {
  session: SessionUser | null
  login: (user: SessionUser) => void
  updateSession: (patch: Partial<Pick<SessionUser, 'name' | 'token' | 'photo'>>) => void
  logout: () => void
  /** Clears this device after the server already ended the sign-in ("Log out of all devices"). */
  logoutLocally: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
