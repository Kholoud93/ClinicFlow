import { useMemo, useState, type ReactNode } from 'react'
import { queryClient } from '../../lib/query-client.ts'
import type { SessionUser } from '../../types/common.types.ts'
import { disablePush } from '../../lib/pwa.ts'
import { authApi } from '../../services/auth-api.ts'
import { AuthContext, type AuthContextValue } from './auth-state.ts'

const storageKey = 'clinicflow-session'

function readSession(): SessionUser | null {
  const raw = localStorage.getItem(storageKey)
  if (!raw) {
    return null
  }

  try {
    const parsed = JSON.parse(raw) as SessionUser
    if ((parsed.role !== 'clinic' && parsed.role !== 'platform') || !parsed.email || !parsed.name) {
      localStorage.removeItem(storageKey)
      return null
    }
    if (typeof parsed.token !== 'string' || !parsed.token) {
      localStorage.removeItem(storageKey)
      return null
    }
    return {
      ...parsed,
      token: parsed.token,
    }
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionUser | null>(() => readSession())

  const value = useMemo<AuthContextValue>(() => {
    function persist(next: SessionUser | null) {
      // Another account or another clinic: drop everything loaded for the old one,
      // so no page shows the previous account's data until a refresh.
      if (next?.email !== session?.email || next?.clinicId !== session?.clinicId) {
        queryClient.clear()
      }
      if (next) {
        localStorage.setItem(storageKey, JSON.stringify(next))
      } else {
        localStorage.removeItem(storageKey)
      }
      setSession(next)
    }

    return {
      session,
      login: (user) => persist(user),
      updateSession: (patch) => {
        if (!session) {
          return
        }
        persist({ ...session, ...patch })
      },
      logout: () => {
        const token = session?.token
        persist(null)
        // A shared front-desk computer must stop showing this member's notices,
        // then the sign-in itself ends on the server.
        void disablePush(token).finally(() => {
          if (token) authApi.logout(token).catch(() => undefined)
        })
      },
    }
  }, [session])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

