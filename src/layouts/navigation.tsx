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

export const clinicNav: NavItem[] = [
  { to: '/app', labelKey: 'nav.dashboard', icon: LayoutDashboard, end: true },
  { to: '/app/patients', labelKey: 'nav.patients', icon: Users },
  { to: '/app/appointments', labelKey: 'nav.appointments', icon: CalendarDays },
  { to: '/app/doctors', labelKey: 'nav.doctors', icon: Stethoscope },
  { to: '/app/specialties', labelKey: 'nav.specialties', icon: Building2 },
  { to: '/app/services', labelKey: 'nav.services', icon: BriefcaseMedical },
  { to: '/app/staff', labelKey: 'nav.staff', icon: UserCog },
  { to: '/app/records', labelKey: 'nav.records', icon: ClipboardPlus },
  { to: '/app/treatment-plans', labelKey: 'nav.treatmentPlans', icon: ClipboardList, feature: 'treatment-plans' },
  { to: '/app/prescriptions', labelKey: 'nav.prescriptions', icon: Pill, feature: 'prescriptions' },
  { to: '/app/packages', labelKey: 'nav.packages', icon: Package, feature: 'packages' },
  { to: '/app/billing', labelKey: 'nav.billing', icon: Receipt },
  { to: '/app/reports', labelKey: 'nav.reports', icon: ChartColumn, roles: ['owner', 'admin', 'accountant'] },
  { to: '/app/audit-log', labelKey: 'nav.auditLog', icon: ShieldCheck, roles: ['owner', 'admin'] },
  { to: '/app/settings', labelKey: 'nav.settings', icon: Settings },
]

export const adminNav: NavItem[] = [
  { to: '/admin', labelKey: 'nav.overview', icon: LayoutDashboard, end: true },
  { to: '/admin/clinics', labelKey: 'nav.clinics', icon: Building2 },
  { to: '/admin/subscriptions', labelKey: 'nav.subscriptions', icon: CreditCard },
]
