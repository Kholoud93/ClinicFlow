import type { SessionUser } from '../../types/common.types.ts'

export type DemoAccount = SessionUser & {
  password: string
  labelKey: 'auth.clinicDemo' | 'auth.psychiatristDemo' | 'auth.therapistDemo' | 'auth.receptionDemo' | 'auth.platformDemo'
}

export const demoAccounts: DemoAccount[] = [
  {
    name: 'Nora Saleh',
    email: 'nora.saleh@sakina.clinic',
    password: 'clinicflow',
    role: 'clinic',
    clinicId: null,
    labelKey: 'auth.clinicDemo',
  },
  {
    name: 'Ahmed Samir',
    email: 'ahmed.samir@sakina.clinic',
    password: 'clinicflow',
    role: 'clinic',
    clinicId: null,
    labelKey: 'auth.psychiatristDemo',
  },
  {
    name: 'Mariam Adel',
    email: 'mariam.adel@sakina.clinic',
    password: 'clinicflow',
    role: 'clinic',
    clinicId: null,
    labelKey: 'auth.therapistDemo',
  },
  {
    name: 'Salma Fathy',
    email: 'reception@sakina.clinic',
    password: 'clinicflow',
    role: 'clinic',
    clinicId: null,
    labelKey: 'auth.receptionDemo',
  },
  {
    name: 'Khloud Ayman',
    email: 'khloudayman96@gmail.com',
    password: 'clinicflow',
    role: 'platform',
    clinicId: null,
    labelKey: 'auth.platformDemo',
  },
]

export function matchDemoAccount(email: string, password: string) {
  return demoAccounts.find(
    (account) => account.email.toLowerCase() === email.trim().toLowerCase() && account.password === password,
  )
}
