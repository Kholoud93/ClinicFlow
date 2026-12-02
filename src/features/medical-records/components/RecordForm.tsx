import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { useDoctors, usePatients, useSaveRecord } from '../../../hooks/use-clinic.ts'
import {
  emptyMentalStatus,
  emptyRisk,
  mentalStatusFields,
  psychiatricRecordTypes,
  recordTypes,
  riskLevels,
  type MedicalRecord,
  type MedicalRecordFormValues,
} from '../../../types/record.types.ts'
import { contentText } from '../../../utils/content.ts'
import { fieldError } from '../../../utils/forms.ts'
import { fullName } from '../../../utils/people.ts'

const riskLevel = z.enum(riskLevels)

const schema = z.object({
  patientId: z.string().min(1, 'required'),
  doctorId: z.string().min(1, 'required'),
  type: z.enum(recordTypes),
  date: z.string().min(1, 'required'),
  reason: z.string().trim().min(2, 'min'),
  historyOfPresentIllness: z.string(),
  mentalStatus: z.object(Object.fromEntries(mentalStatusFields.map((field) => [field, z.string()]))),
  risk: z.object({ suicide: riskLevel, selfHarm: riskLevel, harmToOthers: riskLevel, notes: z.string() }),
  diagnosis: z.string().trim().min(2, 'min'),
  diagnosisCode: z.string().trim().max(40),
  notes: z.string(),
  treatment: z.string(),
})

function today() {
  return new Date().toISOString().slice(0, 10)
}

type RecordFormProps = {
  record?: MedicalRecord
  defaultPatientId?: string
  onDone: (saved?: MedicalRecord) => void
}

export function RecordForm({ record, defaultPatientId, onDone }: RecordFormProps) {
  const { t } = useTranslation()
  const patients = usePatients()
  const doctors = useDoctors()
  const save = useSaveRecord()
  const form = useForm<MedicalRecordFormValues>({
    resolver: zodResolver(schema) as never,
    defaultValues: {
      patientId: record?.patientId ?? defaultPatientId ?? patients.data?.[0]?.id ?? '',
      doctorId: record?.doctorId ?? doctors.data?.[0]?.id ?? '',
      type: record?.type ?? 'psychiatric-assessment',
      date: record?.date ?? today(),
      reason: record ? contentText(t, record.reasonKey, record.reason) : '',
      historyOfPresentIllness: record?.historyOfPresentIllness ?? '',
      mentalStatus: record?.mentalStatus ?? emptyMentalStatus(),
      risk: record?.risk ?? emptyRisk(),
      diagnosis: record ? contentText(t, record.diagnosisKey, record.diagnosis) : '',
      diagnosisCode: record?.diagnosisCode ?? '',
      notes: record ? contentText(t, record.notesKey, record.notes) : '',
      treatment: record?.treatment ?? '',
    },
  })
  const doctorId = useWatch({ control: form.control, name: 'doctorId' })
  const type = useWatch({ control: form.control, name: 'type' })
  const doctor = (doctors.data ?? []).find((item) => item.id === doctorId)
  const psychiatryClinician = doctor?.department === 'psychiatry'
  const psychiatric = psychiatricRecordTypes.includes(type)

  // Psychiatric note types belong to psychiatry clinicians only. Therapy
  // clinicians write a general note until therapy session notes are added.
  useEffect(() => {
    if (!doctor) return
    if (psychiatryClinician && !psychiatricRecordTypes.includes(form.getValues('type'))) {
      form.setValue('type', 'psychiatric-assessment')
    }
    if (!psychiatryClinician && form.getValues('type') !== 'general') {
      form.setValue('type', 'general')
    }
  }, [doctor, form, psychiatryClinician])

  function onSubmit(values: MedicalRecordFormValues) {
    save.mutate(
      { values, id: record?.id },
      {
        onSuccess: (result) => {
          toast.success(t('records.saved'))
          onDone(result)
        },
        onError: () => toast.error(t('common.errorMessage')),
      },
    )
  }

  const errors = form.formState.errors
  const typeOptions = psychiatryClinician
    ? psychiatricRecordTypes.map((value) => ({ value, label: t(`records.types.${value}`) }))
    : [{ value: 'general', label: t('records.types.general') }]

  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <Select label={t('common.patient')} options={(patients.data ?? []).map((patient) => ({ value: patient.id, label: fullName(patient) }))} {...form.register('patientId')} />
      <Select
        label={t('records.clinician')}
        options={(doctors.data ?? []).map((item) => ({ value: item.id, label: `${fullName(item)} · ${t(`departments.${item.department}`)}` }))}
        {...form.register('doctorId')}
      />
      <Select label={t('records.noteType')} options={typeOptions} {...form.register('type')} />
      <Input label={t('common.date')} type="date" error={fieldError(t, errors.date?.message)} {...form.register('date')} />

      <div className="sm:col-span-2">
        <Textarea label={t('records.chiefComplaint')} rows={2} error={fieldError(t, errors.reason?.message)} {...form.register('reason')} />
      </div>

      {type === 'psychiatric-assessment' ? (
        <div className="sm:col-span-2">
          <Textarea label={t('records.historyOfPresentIllness')} {...form.register('historyOfPresentIllness')} />
        </div>
      ) : null}

      {psychiatric ? (
        <>
          <fieldset className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:col-span-2 sm:grid-cols-2 dark:border-slate-700">
            <legend className="px-1 text-sm font-semibold">{t('records.mentalStatus')}</legend>
            {mentalStatusFields.map((field) => (
              <Input key={field} label={t(`records.mse.${field}`)} {...form.register(`mentalStatus.${field}`)} />
            ))}
          </fieldset>

          <fieldset className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:col-span-2 sm:grid-cols-3 dark:border-slate-700">
            <legend className="px-1 text-sm font-semibold">{t('records.riskAssessment')}</legend>
            {(['suicide', 'selfHarm', 'harmToOthers'] as const).map((key) => (
              <Select
                key={key}
                label={t(`records.riskTypes.${key}`)}
                options={riskLevels.map((value) => ({ value, label: t(`records.riskLevels.${value}`) }))}
                {...form.register(`risk.${key}`)}
              />
            ))}
            <div className="sm:col-span-3">
              <Textarea label={t('records.riskNotes')} rows={2} {...form.register('risk.notes')} />
            </div>
          </fieldset>
        </>
      ) : null}

      <Input label={t('records.diagnosis')} error={fieldError(t, errors.diagnosis?.message)} {...form.register('diagnosis')} />
      <Input label={t('records.diagnosisCode')} placeholder="F32.1" {...form.register('diagnosisCode')} />
      <div className="sm:col-span-2">
        <Textarea label={t('records.clinicalNotes')} {...form.register('notes')} />
      </div>
      <div className="sm:col-span-2">
        <Textarea label={t('records.plan')} placeholder={psychiatric ? t('records.psychiatryTreatmentHint') : undefined} {...form.register('treatment')} />
      </div>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button variant="secondary" onClick={() => onDone()}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={save.isPending}>{save.isPending ? t('common.saving') : t('common.save')}</Button>
      </div>
    </form>
  )
}
