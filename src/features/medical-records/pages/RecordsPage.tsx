import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { SearchInput } from '../../../components/common/SearchInput.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useDoctors, usePatients, useRecords, useSaveRecord, useSpecialties } from '../../../hooks/use-clinic.ts'
import type { MedicalRecord, MedicalRecordFormValues } from '../../../types/record.types.ts'
import { contentText } from '../../../utils/content.ts'
import { fieldError } from '../../../utils/forms.ts'
import { formatDate } from '../../../utils/formatDate.ts'
import { findName, fullName } from '../../../utils/people.ts'

function buildSchema(psychiatryVisit: boolean) {
  return z.object({
    patientId: z.string().min(1, 'required'),
    doctorId: z.string().min(1, 'required'),
    date: z.string().min(1, 'required'),
    reason: z.string().trim().min(2, 'min'),
    diagnosis: z.string().trim().min(2, 'min'),
    notes: z.string().trim().min(2, 'min'),
    treatment: z.string().trim().min(2, 'min'),
    bloodPressure: psychiatryVisit ? z.string() : z.string().trim().min(2, 'required'),
    heartRate: psychiatryVisit ? z.number().optional() : z.number().min(30, 'required'),
    temperature: z.number().min(30, 'required'),
  })
}

function isPsychiatrySpecialty(name: string) {
  const value = name.toLowerCase()
  return value.includes('psychiatry') || value.includes('psychiatric') || name.includes('طب نفسي')
}

export function RecordForm({ record, onDone }: { record?: MedicalRecord; onDone: () => void }) {
  const { t } = useTranslation()
  const patients = usePatients()
  const doctors = useDoctors()
  const specialties = useSpecialties()
  const save = useSaveRecord()
  const psychiatryRef = useRef(false)
  const form = useForm<MedicalRecordFormValues>({
    resolver: (values, context, options) =>
      zodResolver(buildSchema(psychiatryRef.current))(values, context, options),
    defaultValues: {
      patientId: record?.patientId ?? patients.data?.[0]?.id ?? '',
      doctorId: record?.doctorId ?? doctors.data?.[0]?.id ?? '',
      date: record?.date ?? '',
      reason: record ? contentText(t, record.reasonKey, record.reason) : '',
      diagnosis: record ? contentText(t, record.diagnosisKey, record.diagnosis) : '',
      notes: record ? contentText(t, record.notesKey, record.notes) : '',
      treatment: record?.treatment ?? '',
      bloodPressure: record?.bloodPressure ?? '',
      heartRate: record?.heartRate ?? 72,
      temperature: record?.temperature ?? 36.6,
    },
  })
  const doctorId = useWatch({ control: form.control, name: 'doctorId' })
  const doctor = (doctors.data ?? []).find((item) => item.id === doctorId)
  const specialty = (specialties.data ?? []).find((item) => item.id === doctor?.specialtyId)
  const psychiatryVisit = specialty
    ? isPsychiatrySpecialty(contentText(t, specialty.nameKey, specialty.name))
    : false
  psychiatryRef.current = psychiatryVisit

  useEffect(() => {
    form.clearErrors(['bloodPressure', 'heartRate'])
    if (psychiatryVisit) {
      form.setValue('bloodPressure', '')
      form.setValue('heartRate', 0)
    }
  }, [form, psychiatryVisit])

  function onSubmit(values: MedicalRecordFormValues) {
    const payload = psychiatryVisit
      ? { ...values, bloodPressure: '', heartRate: 0 }
      : values
    save.mutate(
      { values: payload, id: record?.id },
      { onSuccess: () => { toast.success(t('records.saved')); onDone() } },
    )
  }

  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <Select label={t('common.patient')} options={(patients.data ?? []).map((patient) => ({ value: patient.id, label: fullName(patient) }))} {...form.register('patientId')} />
      <Select label={t('common.doctor')} options={(doctors.data ?? []).map((doctor) => ({ value: doctor.id, label: fullName(doctor) }))} {...form.register('doctorId')} />
      <Input label={t('common.date')} type="date" error={fieldError(t, form.formState.errors.date?.message)} {...form.register('date')} />
      {psychiatryVisit ? null : (
        <>
          <Input label={t('records.bloodPressure')} error={fieldError(t, form.formState.errors.bloodPressure?.message)} {...form.register('bloodPressure')} />
          <Input label={t('records.heartRate')} type="number" {...form.register('heartRate', { valueAsNumber: true })} />
        </>
      )}
      <Input label={t('records.temperature')} type="number" step="0.1" {...form.register('temperature', { valueAsNumber: true })} />
      <div className="sm:col-span-2"><Input label={t('common.reason')} error={fieldError(t, form.formState.errors.reason?.message)} {...form.register('reason')} /></div>
      <div className="sm:col-span-2"><Input label={t('records.diagnosis')} error={fieldError(t, form.formState.errors.diagnosis?.message)} {...form.register('diagnosis')} /></div>
      <div className="sm:col-span-2">
        <Textarea
          label={psychiatryVisit ? t('records.psychiatryNotes') : t('records.clinicalNotes')}
          placeholder={psychiatryVisit ? t('records.psychiatryNotesHint') : undefined}
          error={fieldError(t, form.formState.errors.notes?.message)}
          {...form.register('notes')}
        />
      </div>
      <div className="sm:col-span-2">
        <Textarea
          label={t('records.treatment')}
          placeholder={psychiatryVisit ? t('records.psychiatryTreatmentHint') : undefined}
          error={fieldError(t, form.formState.errors.treatment?.message)}
          {...form.register('treatment')}
        />
      </div>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={save.isPending}>{t('common.save')}</Button>
      </div>
    </form>
  )
}

export function RecordsPage() {
  const { t, i18n } = useTranslation()
  const records = useRecords()
  const patients = usePatients()
  const doctors = useDoctors()
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const filtered = (records.data ?? []).filter((record) => {
    const label = `${findName(patients.data, record.patientId)} ${contentText(t, record.diagnosisKey, record.diagnosis)}`.toLowerCase()
    return label.includes(search.trim().toLowerCase())
  })

  return (
    <QueryState isLoading={records.isLoading || patients.isLoading || doctors.isLoading} isError={records.isError} onRetry={() => void records.refetch()}>
      <PageHeader title={t('records.title')} description={t('records.description')} actions={<Button onClick={() => setCreating(true)}>{t('records.add')}</Button>} />
      <div className="mb-4 max-w-md"><SearchInput label={t('records.search')} value={search} onChange={setSearch} /></div>
      {filtered.length === 0 ? <EmptyState title={t('common.emptyTitle')} description={t('records.empty')} /> : (
        <>
          <DataTable>
            <THead><tr><Th>{t('common.patient')}</Th><Th>{t('common.date')}</Th><Th>{t('records.diagnosis')}</Th><Th>{t('common.doctor')}</Th><Th>{t('common.actions')}</Th></tr></THead>
            <tbody>
              {filtered.map((record) => (
                <tr key={record.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <Td className="font-medium">{findName(patients.data, record.patientId)}</Td>
                  <Td>{formatDate(record.date, i18n.language)}</Td>
                  <Td>{contentText(t, record.diagnosisKey, record.diagnosis)}</Td>
                  <Td>{findName(doctors.data, record.doctorId)}</Td>
                  <Td><Link className="text-sm font-medium text-teal-700" to={`/app/records/${record.id}`}>{t('common.view')}</Link></Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <MobileCards>
            {filtered.map((record) => (
              <RecordCard key={record.id} title={findName(patients.data, record.patientId)} meta={<p>{contentText(t, record.diagnosisKey, record.diagnosis)}</p>} action={<Link className="text-sm font-medium text-teal-700" to={`/app/records/${record.id}`}>{t('common.view')}</Link>} />
            ))}
          </MobileCards>
        </>
      )}
      <Modal wide open={creating} title={t('records.add')} onClose={() => setCreating(false)}>
        {creating ? <RecordForm onDone={() => setCreating(false)} /> : null}
      </Modal>
    </QueryState>
  )
}
