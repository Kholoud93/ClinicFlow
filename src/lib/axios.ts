import axios from 'axios'

const storageKey = 'clinicflow-session'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const raw = localStorage.getItem(storageKey)
  if (!raw) {
    return config
  }
  try {
    const session = JSON.parse(raw) as { token?: string; clinicId?: string | null; role?: string }
    // A request that names its own token (logging out an older sign-in) keeps it.
    if (session.token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${session.token}`
    }
    if (session.role === 'clinic' && session.clinicId) {
      config.headers['X-Clinic-Id'] = session.clinicId
    }
  } catch {
    return config
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status
    if (status === 401) {
      localStorage.removeItem(storageKey)
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/book') && !window.location.pathname.startsWith('/q/') && !window.location.pathname.startsWith('/queue/') && !window.location.pathname.startsWith('/v/')) {
        window.location.assign('/login')
      }
    }
    return Promise.reject(error)
  },
)
