import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useCan, useHasTherapists, useMyClinicianProfile, useSaveCareTeam } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { Doctor } from '../../../types/doctor.types.ts'
import type { Patient } from '../../../types/patient.types.ts'
import { cn } from '../../../utils/cn.ts'
import { findName, fullName } from '../../../utils/people.ts'

/** The patient's following doctor and therapist, changeable in place. */
export function CareTeamCard({ patient, doctors }: { patient: Patient; doctors: Doctor[] }) {
  const { t } = useTranslation()
  const me = useMyClinicianProfile()
  const canEdit = useCan('patients.edit')
  // A clinic without therapists (or a patient without one) has no therapist slot.
  const showTherapist = useHasTherapists() || Boolean(patient.primaryTherapistId)
  const save = useSaveCareTeam()
  const [editing, setEditing] = useState(false)
  const [doctorId, setDoctorId] = useState(patient.primaryDoctorId ?? '')
  const [therapistId, setTherapistId] = useState(patient.primaryTherapistId ?? '')
  const options = [{ value: '', label: '—' }, ...doctors.filter((doctor) => (doctor.status !== 'on-leave' && !doctor.deleted) || doctor.id === doctorId || doctor.id === therapistId).map((doctor) => ({ value: doctor.id, label: fullName(doctor) }))]

  function open() {
    setDoctorId(patient.primaryDoctorId ?? '')
    setTherapistId(patient.primaryTherapistId ?? '')
    setEditing(true)
  }

  return (
    <section className={cn(cardClass, 'p-4')}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">{t('patients.careTeam')}</h2>
        {canEdit ? (
          <Button size="sm" variant="ghost" aria-label={t('patients.editCareTeam')} onClick={open}>
            <Pencil className="h-4 w-4" />
          </Button>
        ) : null}
      </div>
      <div className={cn('grid gap-3', showTherapist && 'sm:grid-cols-2')}>
        {([
          ['primaryDoctor', patient.primaryDoctorId],
          ...(showTherapist ? [['primaryTherapist', patient.primaryTherapistId]] as const : []),
        ] as const).map(([key, id]) => (
          <div key={key} className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-2.5 dark:border-teal-900 dark:bg-teal-950/40">
            <p className="text-xs font-medium text-teal-800 dark:text-teal-200">{t(`patients.${key}`)}</p>
            <p className="mt-0.5 font-semibold text-slate-900 dark:text-slate-50">
              {id ? findName(doctors, id) : '—'}
              {id && id === me.data?.id ? <span className="ms-2 rounded-full bg-teal-600 px-2 py-0.5 text-xs font-medium text-white">{t('patients.you')}</span> : null}
            </p>
          </div>
        ))}
      </div>
      <Modal open={editing} title={t('patients.editCareTeam')} onClose={() => setEditing(false)}>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            save.mutate(
              { id: patient.id, primaryDoctorId: doctorId, primaryTherapistId: therapistId },
              {
                onSuccess: () => {
                  toast.success(t('patients.careTeamSaved'))
                  setEditing(false)
                },
                onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
              },
            )
          }}
        >
          <Select searchable label={t('patients.primaryDoctor')} options={options} value={doctorId} onChange={(event) => setDoctorId(event.target.value)} />
          {showTherapist ? <Select searchable label={t('patients.primaryTherapist')} options={options} value={therapistId} onChange={(event) => setTherapistId(event.target.value)} /> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditing(false)}>{t('common.cancel')}</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? t('common.saving') : t('common.save')}</Button>
          </div>
        </form>
      </Modal>
    </section>
  )
}
