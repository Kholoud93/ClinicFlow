import { CalendarPlus, Plus, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../components/ui/Button.tsx'
import { Menu, MenuItem } from '../../../components/ui/Menu.tsx'
import { useCan } from '../../../hooks/use-clinic.ts'
import { todayIso } from '../../../utils/formatDate.ts'
import { AddPatientModal, BookAppointmentModal } from './QuickBooking.tsx'

/** The header's plus: a new appointment or a new patient from any page. */
export function QuickAdd() {
  const { t } = useTranslation()
  const canBook = useCan('appointments.edit')
  const canAddPatient = useCan('patients.edit')
  const [open, setOpen] = useState<'' | 'visit' | 'patient'>('')
  if (!canBook && !canAddPatient) return null

  return (
    <>
      <Menu
        label={t('dayBoard.quickAdd')}
        trigger={
          <Button variant="ghost" size="icon" aria-label={t('dayBoard.quickAdd')}>
            <Plus className="h-5 w-5" />
          </Button>
        }
      >
        {canBook ? (
          <MenuItem onSelect={() => setOpen('visit')}>
            <span className="flex items-center gap-2"><CalendarPlus className="h-4 w-4" aria-hidden />{t('dayBoard.newVisit')}</span>
          </MenuItem>
        ) : null}
        {canAddPatient ? (
          <MenuItem onSelect={() => setOpen('patient')}>
            <span className="flex items-center gap-2"><UserPlus className="h-4 w-4" aria-hidden />{t('dayBoard.newPatient')}</span>
          </MenuItem>
        ) : null}
      </Menu>
      <BookAppointmentModal open={open === 'visit'} date={todayIso()} onClose={() => setOpen('')} />
      <AddPatientModal open={open === 'patient'} onClose={() => setOpen('')} />
    </>
  )
}
