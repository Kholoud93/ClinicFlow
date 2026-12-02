import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { useSaveAppointment } from '../../../hooks/use-clinic.ts'
import type { Appointment, AppointmentFormValues } from '../../../types/appointment.types.ts'
import type { ClinicService } from '../../../types/catalog.types.ts'
import type { Doctor } from '../../../types/doctor.types.ts'
import type { Patient } from '../../../types/patient.types.ts'
import { contentText } from '../../../utils/content.ts'
import { fieldError } from '../../../utils/forms.ts'
import { fullName } from '../../../utils/people.ts'
import { buildSlots } from '../../../utils/slots.ts'
import { formatTime } from '../../../utils/formatDate.ts'

const schema = z.object({
  patientId: z.string().min(1, 'required'),
  doctorId: z.string().min(1, 'required'),
  serviceId: z.string().min(1, 'required'),
  date: z.string().min(1, 'required'),
  time: z.string().min(1, 'slot'),
  status: z.enum(['pending', 'confirmed', 'completed', 'cancelled', 'no-show']),
  source: z.enum(['reception', 'online']),
  reason: z.string().trim().min(2, 'min'),
})

type AppointmentFormProps = {
  appointment?: Appointment
  patients: Patient[]
  doctors: Doctor[]
  services: ClinicService[]
  appointments: Appointment[]
  onSaved: () => void
  onCancel: () => void
}

export function AppointmentForm({
  appointment,
  patients,
  doctors,
  services,
  appointments,
  onSaved,
  onCancel,
}: AppointmentFormProps) {
  const { t, i18n } = useTranslation()
  const save = useSaveAppointment()
  const form = useForm<AppointmentFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      patientId: appointment?.patientId ?? patients[0]?.id ?? '',
      doctorId: appointment?.doctorId ?? doctors[0]?.id ?? '',
      serviceId: appointment?.serviceId ?? '',
      date: appointment?.date ?? '',
      time: appointment?.time ?? '',
      status: appointment?.status ?? 'confirmed',
      source: appointment?.source ?? 'reception',
      reason: appointment ? contentText(t, appointment.reasonKey, appointment.reason) : '',
    },
  })
  const doctorId = useWatch({ control: form.control, name: 'doctorId' })
  const date = useWatch({ control: form.control, name: 'date' })
  const time = useWatch({ control: form.control, name: 'time' })
  const doctor = doctors.find((item) => item.id === doctorId)
  const doctorServices = services.filter((service) => doctor?.serviceIds.includes(service.id))
  const slots = doctor && date ? buildSlots(doctor.workingHours, appointments, doctor.id, date, appointment?.id) : []

  function onSubmit(values: AppointmentFormValues) {
    save.mutate(
      { values, id: appointment?.id },
      {
        onSuccess: () => {
          toast.success(t('appointments.saved'))
          onSaved()
        },
        onError: () => toast.error(t('appointments.noSlots')),
      },
    )
  }

  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <Select label={t('common.patient')} options={patients.map((patient) => ({ value: patient.id, label: fullName(patient) }))} error={fieldError(t, form.formState.errors.patientId?.message)} {...form.register('patientId')} />
      <Select label={t('common.doctor')} options={doctors.map((item) => ({ value: item.id, label: fullName(item) }))} error={fieldError(t, form.formState.errors.doctorId?.message)} {...form.register('doctorId')} />
      <Select label={t('common.service')} options={doctorServices.map((service) => ({ value: service.id, label: contentText(t, service.nameKey, service.name) }))} error={fieldError(t, form.formState.errors.serviceId?.message)} {...form.register('serviceId')} />
      <Input label={t('common.date')} type="date" error={fieldError(t, form.formState.errors.date?.message)} {...form.register('date')} />
      <div className="sm:col-span-2">
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{t('appointments.slot')}</p>
        {slots.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">{t('appointments.noSlots')}</p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-2">
            {slots.map((slot) => (
              <button
                key={slot}
                type="button"
                className={`rounded-xl border px-3 py-1.5 text-sm ${time === slot ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-300 dark:border-slate-700'}`}
                onClick={() => form.setValue('time', slot, { shouldValidate: true })}
              >
                {formatTime(slot, i18n.language)}
              </button>
            ))}
          </div>
        )}
        {form.formState.errors.time ? <p className="mt-2 text-xs text-rose-600">{fieldError(t, form.formState.errors.time.message)}</p> : null}
      </div>
      <Select
        label={t('common.status')}
        options={['pending', 'confirmed', 'completed', 'cancelled', 'no-show'].map((status) => ({ value: status, label: t(`status.${status}`) }))}
        {...form.register('status')}
      />
      <Select
        label={t('common.source')}
        options={['reception', 'online'].map((source) => ({ value: source, label: t(`status.${source}`) }))}
        {...form.register('source')}
      />
      <div className="sm:col-span-2">
        <Textarea label={t('appointments.reason')} error={fieldError(t, form.formState.errors.reason?.message)} {...form.register('reason')} />
      </div>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button variant="secondary" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={save.isPending}>{save.isPending ? t('common.saving') : t('common.save')}</Button>
      </div>
    </form>
  )
}
