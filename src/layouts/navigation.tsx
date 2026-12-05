import type { ClinicFeature } from '../types/clinic-type.ts'
import {
  BriefcaseMedical,
  Building2,
  CalendarDays,
  ChartColumn,
  ClipboardList,
  ClipboardPlus,
  ShieldCheck,
  Package,
  CreditCard,
  LayoutDashboard,
  Pill,
  Receipt,
  Settings,
  Stethoscope,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

export type NavItem = {
  to: string
  labelKey: string
  icon: LucideIcon
  end?: boolean
  pinBottom?: boolean
  feature?: ClinicFeature
  /** Only shown to these clinic roles. */
  roles?: string[]
}

// Clinic roles, matching the server's access rules (backend/src/constants/roles.js).
const MANAGERS = ['owner', 'admin']
const CLINICIANS = ['doctor', 'psychiatrist', 'therapist']
/** Patients and appointments: everyone except the accountant. */
const CLINICAL = [...MANAGERS, ...CLINICIANS, 'receptionist']
/** Clinical notes, plans and prescriptions: never reception or accounts. */
const MEDICAL = [...MANAGERS, ...CLINICIANS]
/** Invoices and payments. */
const BILLING = [...MANAGERS, 'accountant', 'receptionist']

export const clinicNav: NavItem[] = [
  { to: '/app', labelKey: 'nav.dashboard', icon: LayoutDashboard, end: true },
  { to: '/app/patients', labelKey: 'nav.patients', icon: Users, roles: CLINICAL },
  { to: '/app/appointments', labelKey: 'nav.appointments', icon: CalendarDays, roles: CLINICAL },
  { to: '/app/doctors', labelKey: 'nav.doctors', icon: Stethoscope, roles: MANAGERS },
  { to: '/app/specialties', labelKey: 'nav.specialties', icon: Building2, roles: MANAGERS },
  { to: '/app/services', labelKey: 'nav.services', icon: BriefcaseMedical, roles: MANAGERS },
  { to: '/app/staff', labelKey: 'nav.staff', icon: UserCog, roles: MANAGERS },
  { to: '/app/records', labelKey: 'nav.records', icon: ClipboardPlus, roles: MEDICAL },
  { to: '/app/treatment-plans', labelKey: 'nav.treatmentPlans', icon: ClipboardList, feature: 'treatment-plans', roles: MEDICAL },
  { to: '/app/prescriptions', labelKey: 'nav.prescriptions', icon: Pill, feature: 'prescriptions', roles: MEDICAL },
  { to: '/app/packages', labelKey: 'nav.packages', icon: Package, feature: 'packages', roles: BILLING },
  { to: '/app/billing', labelKey: 'nav.billing', icon: Receipt, roles: BILLING },
  { to: '/app/finance', labelKey: 'nav.finance', icon: Wallet, roles: ['owner', 'admin', 'accountant'] },
  { to: '/app/reports', labelKey: 'nav.reports', icon: ChartColumn, roles: ['owner', 'admin', 'accountant'] },
  { to: '/app/audit-log', labelKey: 'nav.auditLog', icon: ShieldCheck, roles: MANAGERS },
  { to: '/app/settings', labelKey: 'nav.settings', icon: Settings },
]

/** The menu item a path belongs to, e.g. /app/records/123 → records. */
export function navItemFor(pathname: string): NavItem | undefined {
  return clinicNav
    .filter((item) => !item.end && (pathname === item.to || pathname.startsWith(`${item.to}/`)))
    .sort((a, b) => b.to.length - a.to.length)[0]
}

export const adminNav: NavItem[] = [
  { to: '/admin', labelKey: 'nav.overview', icon: LayoutDashboard, end: true },
  { to: '/admin/clinics', labelKey: 'nav.clinics', icon: Building2 },
  { to: '/admin/subscriptions', labelKey: 'nav.subscriptions', icon: CreditCard },
]
