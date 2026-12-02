export type ThemeMode = 'light' | 'dark'

export type SelectOption = {
  label: string
  value: string
}

export type SessionRole = 'clinic' | 'platform'

export type SessionUser = {
  name: string
  email: string
  role: SessionRole
  clinicId: string | null
  token?: string
}

export type Activity = {
  id: string
  clinicId: string
  messageKey: string
  name: string
  createdAt: string
}

export type AppNotification = {
  id: string
  titleKey: string
  bodyKey: string
  name: string
  createdAt: string
  read: boolean
}
