import { useTranslation } from 'react-i18next'
import { Modal } from '../../../components/ui/Modal.tsx'
import { useAppointments, useDoctors, usePatients, useServices } from '../../../hooks/use-clinic.ts'
import { AppointmentForm } from '../../appointments/components/AppointmentForm.tsx'
import { PatientForm } from '../../patients/components/PatientForm.tsx'

// The lists the booking form needs load only once it is open.
function BookingForm({ date, onDone }: { date: string; onDone: () => void }) {
  const appointments = useAppointments()
  const patients = usePatients()
  const doctors = useDoctors()
  const services = useServices()
  return (
    <AppointmentForm
      initialDate={date}
      patients={patients.data ?? []}
      doctors={doctors.data ?? []}
      services={services.data ?? []}
      appointments={appointments.data ?? []}
      onCancel={onDone}
      onSaved={onDone}
    />
  )
}

/** Books a visit from the dashboard without leaving it. */
export function BookAppointmentModal({ open, date, onClose }: { open: boolean; date: string; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Modal wide open={open} title={t('appointments.add')} onClose={onClose}>
      {open ? <BookingForm date={date} onDone={onClose} /> : null}
    </Modal>
  )
}

/** Adds a patient from the dashboard without leaving it. */
export function AddPatientModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Modal wide open={open} title={t('patients.add')} onClose={onClose}>
      {open ? <PatientForm onCancel={onClose} onSaved={onClose} /> : null}
    </Modal>
  )
}
