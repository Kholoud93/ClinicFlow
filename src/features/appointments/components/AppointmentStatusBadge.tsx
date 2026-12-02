import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'

export function AppointmentStatusBadge({ status }: { status: string }) {
  return <StatusBadge status={status} />
}
