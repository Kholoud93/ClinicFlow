import type { ClinicFeature } from '../types/clinic-type.ts'
import {
  BriefcaseMedical,
  Banknote,
  Building2,
  Handshake,
  CalendarDays,
  ChartColumn,
  ClipboardList,
  ClipboardPlus,
  ShieldCheck,
  Package,
  CreditCard,
  History,
  LayoutDashboard,
  Pill,
  Receipt,
  Settings,
  Stethoscope,
  UserCog,
  UserPlus,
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
  /** Only shown to members with this permission. */
  permission?: string
  /** Only in a clinic with its own brand and website. */
  ownSiteOnly?: boolean
}

// Clinical notes and staff stay tied to roles; everything else follows the clinic's
// permission settings (backend/src/constants/permissions.js).
const MANAGERS = ['owner', 'admin']
const CLINICIANS = ['doctor', 'psychiatrist', 'therapist']
/** Clinical notes, plans and prescriptions: never reception or accounts. */
const MEDICAL = [...MANAGERS, ...CLINICIANS]

export const clinicNav: NavItem[] = [
  { to: '/app', labelKey: 'nav.dashboard', icon: LayoutDashboard, end: true },
  { to: '/app/patients', labelKey: 'nav.patients', icon: Users, permission: 'patients.view' },
  { to: '/app/appointments', labelKey: 'nav.appointments', icon: CalendarDays, permission: 'appointments.view' },
  { to: '/app/doctors', labelKey: 'nav.doctors', icon: Stethoscope, permission: 'catalog.edit' },
  { to: '/app/specialties', labelKey: 'nav.specialties', icon: Building2, permission: 'catalog.edit' },
  { to: '/app/services', labelKey: 'nav.services', icon: BriefcaseMedical, permission: 'catalog.edit' },
  { to: '/app/staff', labelKey: 'nav.staff', icon: UserCog, roles: MANAGERS },
  { to: '/app/job-applications', labelKey: 'nav.jobApplications', icon: UserPlus, roles: MANAGERS, ownSiteOnly: true },
  { to: '/app/records', labelKey: 'nav.records', icon: ClipboardPlus, roles: MEDICAL },
  { to: '/app/treatment-plans', labelKey: 'nav.treatmentPlans', icon: ClipboardList, feature: 'treatment-plans', roles: MEDICAL },
  { to: '/app/prescriptions', labelKey: 'nav.prescriptions', icon: Pill, feature: 'prescriptions', roles: MEDICAL },
  { to: '/app/packages', labelKey: 'nav.packages', icon: Package, feature: 'packages', permission: 'billing.view' },
  { to: '/app/contracts', labelKey: 'nav.contracts', icon: Handshake, permission: 'finance.view' },
  { to: '/app/billing', labelKey: 'nav.billing', icon: Receipt, permission: 'billing.view' },
  { to: '/app/cash-drawer', labelKey: 'nav.cashDrawer', icon: Banknote, permission: 'billing.view' },
  { to: '/app/finance', labelKey: 'nav.finance', icon: Wallet, permission: 'finance.view' },
  { to: '/app/reports', labelKey: 'nav.reports', icon: ChartColumn, permission: 'finance.view' },
  { to: '/app/audit-log', labelKey: 'nav.auditLog', icon: ShieldCheck, permission: 'audit.view' },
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
  { to: '/admin/collections', labelKey: 'nav.collections', icon: Wallet },
  { to: '/admin/activity', labelKey: 'nav.activity', icon: History },
]
