import { demoClinicId } from '../../data/seed.ts'
import type { SessionUser } from '../../types/common.types.ts'

export type DemoAccount = SessionUser & {
  password: string
  labelKey: 'auth.clinicDemo' | 'auth.platformDemo'
}

export const demoAccounts: DemoAccount[] = [
  {
    name: 'Nora Saleh',
    email: 'nora.saleh@alnoor.clinic',
    password: 'clinicflow',
    role: 'clinic',
    clinicId: demoClinicId,
    labelKey: 'auth.clinicDemo',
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
