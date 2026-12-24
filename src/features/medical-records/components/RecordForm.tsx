import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useId, useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { useDoctors, useMyClinicianProfile, usePackages, usePatientPackages, usePatients, useRecentRecords, useSaveRecord } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import {
  emptyMentalStatus,
  emptyOrganicHistory,
  emptyRisk,
  emptySession,
  mentalStatusFields,
  organicHistoryFields,
  psychiatricRecordTypes,
  recordTypes,
  riskLevels,
  type MedicalRecord,
  type MedicalRecordFormValues,
} from '../../../types/record.types.ts'
import { contentText } from '../../../utils/content.ts'
import { fieldError } from '../../../utils/forms.ts'
import { fullName } from '../../../utils/people.ts'
import { cn } from '../../../utils/cn.ts'
import { learnFromNotes } from '../assistant/note-suggestions.ts'
import { PlanSuggestions } from '../assistant/PlanSuggestions.tsx'
import { VoiceButton } from '../assistant/VoiceButton.tsx'
import { useHasDepartments } from '../../../hooks/use-clinic.ts'
import { todayIso } from '../../../utils/formatDate.ts'

const riskLevel = z.enum(riskLevels)

const schema = z.object({
  patientId: z.string().min(1, 'required'),
  doctorId: z.string().min(1, 'required'),
  type: z.enum(recordTypes),
  date: z.string().min(1, 'required'),
  reason: z.string().trim().min(2, 'min'),
  complaintInformant: z.string(),
  historyOfPresentIllness: z.string(),
  organicHistory: z.object(Object.fromEntries(organicHistoryFields.map((field) => [field, z.string()]))),
  differentialDiagnosis: z.string(),
  mentalStatus: z.object(Object.fromEntries(mentalStatusFields.map((field) => [field, z.string()]))),
  risk: z.object({ suicide: riskLevel, selfHarm: riskLevel, harmToOthers: riskLevel, notes: z.string() }),
  session: z.object({
    modality: z.string(),
    interventions: z.string(),
    response: z.string(),
    homework: z.string(),
  }),
  patientPackageId: z.string(),
  diagnosis: z.string().trim().min(2, 'min'),
  diagnosisCode: z.string().trim().max(40),
  notes: z.string(),
  privateNotes: z.string(),
  treatment: z.string(),
})

function today() {
  return todayIso()
}

type RecordFormProps = {
  record?: MedicalRecord
  defaultPatientId?: string
  defaultDate?: string
  appointmentId?: string
  packageAlreadyUsed?: boolean
  onDone: (saved?: MedicalRecord) => void
}

export function RecordForm({ record, defaultPatientId, defaultDate, appointmentId, packageAlreadyUsed, onDone }: RecordFormProps) {
  const { t } = useTranslation()
  const hasDepartments = useHasDepartments()
  const patients = usePatients()
  const doctors = useDoctors()
  const me = useMyClinicianProfile()
  const catalog = usePackages()
  const save = useSaveRecord()
  const form = useForm<MedicalRecordFormValues>({
    resolver: zodResolver(schema) as never,
    defaultValues: {
      patientId: record?.patientId ?? defaultPatientId ?? '',
      // The author is always the signed-in clinician; the server enforces it too.
      doctorId: record?.doctorId ?? me.data?.id ?? '',
      type: record?.type ?? (me.data?.department === 'therapy' ? 'therapy-session' : 'psychiatric-assessment'),
      date: record?.date ?? defaultDate ?? today(),
      reason: record ? contentText(t, record.reasonKey, record.reason) : '',
      complaintInformant: record?.complaintInformant ?? '',
      historyOfPresentIllness: record?.historyOfPresentIllness ?? '',
      organicHistory: record?.organicHistory ?? emptyOrganicHistory(),
      differentialDiagnosis: record?.differentialDiagnosis ?? '',
      mentalStatus: record?.mentalStatus ?? emptyMentalStatus(),
      risk: record?.risk ?? emptyRisk(),
      session: record?.session ?? emptySession(),
      patientPackageId: '',
      diagnosis: record ? contentText(t, record.diagnosisKey, record.diagnosis) : '',
      diagnosisCode: record?.diagnosisCode ?? '',
      notes: record ? contentText(t, record.notesKey, record.notes) : '',
      privateNotes: record?.privateNotes ?? '',
      treatment: record?.treatment ?? '',
    },
  })
  const doctorId = useWatch({ control: form.control, name: 'doctorId' })
  const patientId = useWatch({ control: form.control, name: 'patientId' })
  const diagnosisText = useWatch({ control: form.control, name: 'diagnosis' }) ?? ''
  // The free assistant: suggestions learned from this doctor's latest notes.
  const pastRecords = useRecentRecords(doctorId)
  const learned = useMemo(
    () => learnFromNotes(
      (pastRecords.data ?? []).filter((item) => item.id !== record?.id),
      doctorId,
      (item, field) => (field === 'diagnosis' ? contentText(t, item.diagnosisKey, item.diagnosis) : item.treatment),
    ),
    [pastRecords.data, doctorId, record?.id, t],
  )
  const diagnosisListId = useId()
  const appendTo = (field: 'reason' | 'notes' | 'treatment' | 'diagnosis') => (text: string) => {
    const current = form.getValues(field) ?? ''
    form.setValue(field, current.trim() ? `${current.trimEnd()} ${text}` : text, { shouldDirty: true })
  }
  const type = useWatch({ control: form.control, name: 'type' })
  const enrollments = usePatientPackages(patientId)
  const doctor = (doctors.data ?? []).find((item) => item.id === doctorId)
  const psychiatryClinician = doctor?.department === 'psychiatry'
  const therapyClinician = doctor?.department === 'therapy'
  const psychiatric = psychiatricRecordTypes.includes(type)
  const therapy = type === 'therapy-session'
  const assessment = type === 'psychiatric-assessment'
  const openPackages = (enrollments.data ?? []).filter((item) => {
    if (item.unit === 'pulses' || item.status !== 'active' || item.sessionsUsed >= item.sessionsTotal) return false
    if (!catalog.data) return true
    return catalog.data.find((entry) => entry.id === item.packageId)?.department === 'therapy'
  })

  useEffect(() => {
    if (!doctor || record) return
    if (psychiatryClinician && !psychiatricRecordTypes.includes(form.getValues('type'))) {
      form.setValue('type', 'psychiatric-assessment')
    }
    if (therapyClinician && form.getValues('type') !== 'therapy-session') {
      form.setValue('type', 'therapy-session')
    }
    if (!psychiatryClinician && !therapyClinician && form.getValues('type') !== 'general') {
      form.setValue('type', 'general')
    }
  }, [doctor, form, psychiatryClinician, record, therapyClinician])

  useEffect(() => {
    if (!record && me.data && form.getValues('doctorId') !== me.data.id) {
      form.setValue('doctorId', me.data.id)
    }
  }, [form, me.data, record])

  useEffect(() => {
    const selected = form.getValues('patientPackageId')
    if (selected && !openPackages.some((item) => item.id === selected)) {
      form.setValue('patientPackageId', '')
    }
  }, [form, openPackages])

  function onSubmit(values: MedicalRecordFormValues) {
    save.mutate(
      { values, id: record?.id, appointmentId: record?.appointmentId ?? appointmentId },
      {
        onSuccess: (result) => {
          toast.success(t('records.saved'))
          onDone(result)
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  const errors = form.formState.errors
  const typeOptions = psychiatryClinician
    ? psychiatricRecordTypes.map((value) => ({ value, label: t(`records.types.${value}`) }))
    : therapyClinician
      ? [{ value: 'therapy-session' as const, label: t('records.types.therapy-session') }]
      : [{ value: 'general' as const, label: t('records.types.general') }]
  const options = record && !typeOptions.some((item) => item.value === record.type)
    ? [{ value: record.type, label: t(`records.types.${record.type}`) }, ...typeOptions]
    : typeOptions

  if (!record && me.isSuccess && !me.data) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('records.clinicianOnly')}</p>
        <div className="flex justify-end">
          <Button variant="secondary" onClick={() => onDone()}>{t('common.close')}</Button>
        </div>
      </div>
    )
  }

  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <Select label={t('common.patient')} searchable disabled={Boolean(appointmentId)} options={[{ value: '', label: t('common.select') }, ...(patients.data ?? []).filter((patient) => !patient.deleted || patient.id === form.getValues('patientId')).map((patient) => ({ value: patient.id, label: fullName(patient) }))]} error={fieldError(t, errors.patientId?.message)} required {...form.register('patientId')} />
      <Input
        label={t('records.clinician')}
        readOnly
        value={doctor ? (hasDepartments ? `${fullName(doctor)} · ${t(`departments.${doctor.department}`)}` : fullName(doctor)) : ''}
      />
      <Select label={t('records.noteType')} options={options} {...form.register('type')} value={type} />
      <Input label={t('common.date')} type="date" error={fieldError(t, errors.date?.message)} required {...form.register('date')} />

      <div className={cn('relative', assessment ? undefined : 'sm:col-span-2')}>
        <span className="absolute end-0 top-0"><VoiceButton field={t('records.chiefComplaint')} onText={appendTo('reason')} /></span>
        <Textarea
          label={therapy ? t('records.sessionFocus') : assessment ? t('records.complaintPatient') : t('records.chiefComplaint')}
          rows={assessment ? 3 : 2}
          error={fieldError(t, errors.reason?.message)}
          required {...form.register('reason')}
        />
      </div>
      {assessment ? (
        <Textarea label={t('records.complaintInformant')} rows={3} placeholder={t('records.complaintInformantHint')} {...form.register('complaintInformant')} />
      ) : null}

      {assessment ? (
        <div className="sm:col-span-2">
          <Textarea label={t('records.historyOfPresentIllness')} {...form.register('historyOfPresentIllness')} />
        </div>
      ) : null}

      {assessment ? (
        <fieldset className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:col-span-2 sm:grid-cols-2 dark:border-slate-700">
          <legend className="px-1 text-sm font-semibold">{t('records.organicHistory')}</legend>
          <p className="text-xs text-slate-500 sm:col-span-2">{t('records.organicHistoryHint')}</p>
          {organicHistoryFields.map((field) => (
            <Input key={field} label={t(`records.organic.${field}`)} {...form.register(`organicHistory.${field}`)} />
          ))}
        </fieldset>
      ) : null}

      {psychiatric ? (
        <fieldset className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:col-span-2 sm:grid-cols-2 dark:border-slate-700">
          <legend className="px-1 text-sm font-semibold">{t('records.mentalStatus')}</legend>
          {mentalStatusFields.map((field) => (
            <Input key={field} label={t(`records.mse.${field}`)} {...form.register(`mentalStatus.${field}`)} />
          ))}
        </fieldset>
      ) : null}

      {therapy ? (
        <fieldset className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:col-span-2 dark:border-slate-700">
          <legend className="px-1 text-sm font-semibold">{t('records.types.therapy-session')}</legend>
          <Input label={t('records.modality')} placeholder={t('records.modalityHint')} {...form.register('session.modality')} />
          <Textarea label={t('records.interventions')} {...form.register('session.interventions')} />
          <Textarea label={t('records.response')} {...form.register('session.response')} />
          <Textarea label={t('records.homework')} rows={2} {...form.register('session.homework')} />
          {/* A visit's own note: the visit takes a session from a package that covers its service when it finishes. */}
          {record || packageAlreadyUsed || appointmentId ? (
            packageAlreadyUsed ? <p className="text-sm text-slate-500">{t('records.packageAlreadyUsed')}</p> : null
          ) : (
            <Select
              label={t('records.sessionPackage')}
              options={[
                { value: '', label: t('records.noPackage') },
                ...openPackages.map((item) => {
                  const pack = (catalog.data ?? []).find((entry) => entry.id === item.packageId)
                  const left = item.sessionsTotal - item.sessionsUsed
                  return { value: item.id, label: `${pack?.name ?? item.packageId} · ${t('packages.left', { count: left })}` }
                }),
              ]}
              {...form.register('patientPackageId')}
            />
          )}
        </fieldset>
      ) : null}

      {psychiatric || therapy ? (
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
      ) : null}

      <div className="relative">
        <span className="absolute end-0 top-0"><VoiceButton field={t('records.diagnosis')} onText={appendTo('diagnosis')} /></span>
        <Input
          label={t('records.diagnosis')}
          list={diagnosisListId}
          autoComplete="off"
          error={fieldError(t, errors.diagnosis?.message)}
          required {...form.register('diagnosis', {
            // Fill in the code this doctor usually writes for the diagnosis.
            onChange: (event) => {
              const code = learned.codeFor(event.target.value)
              if (code && !form.getValues('diagnosisCode')) form.setValue('diagnosisCode', code, { shouldDirty: true })
            },
          })}
        />
        <datalist id={diagnosisListId}>
          {learned.diagnoses.map((item) => <option key={item.diagnosis} value={item.diagnosis}>{item.code}</option>)}
        </datalist>
      </div>
      <Input label={t(type === 'general' ? 'records.diagnosisCodeIcd' : 'records.diagnosisCode')} placeholder={type === 'general' ? undefined : 'F32.1'} {...form.register('diagnosisCode')} />
      <PlanSuggestions
        diagnosis={diagnosisText.trim()}
        plans={learned.plansFor(diagnosisText)}
        onUse={(plan) => {
          const current = form.getValues('treatment') ?? ''
          form.setValue('treatment', current.trim() ? `${current.trimEnd()}\n${plan}` : plan, { shouldDirty: true })
        }}
      />
      {assessment ? (
        <div className="sm:col-span-2">
          <Textarea label={t('records.differentialDiagnosis')} rows={2} {...form.register('differentialDiagnosis')} />
        </div>
      ) : null}
      <div className="relative sm:col-span-2">
        <span className="absolute end-0 top-0"><VoiceButton field={t('records.clinicalNotes')} onText={appendTo('notes')} /></span>
        <Textarea label={therapy ? t('records.sessionNotes') : t('records.clinicalNotes')} {...form.register('notes')} />
      </div>
      {/* Private notes: the author and the owner or admins only; nobody else editing ever sees them. */}
      {therapy && record?.privateNotes !== null ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 sm:col-span-2 dark:border-amber-900 dark:bg-amber-950/30">
          <Textarea label={t('records.privateNotes')} {...form.register('privateNotes')} />
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">{t('records.privateNotesHint')}</p>
        </div>
      ) : null}
      <div className="relative sm:col-span-2">
        <span className="absolute end-0 top-0"><VoiceButton field={t('records.plan')} onText={appendTo('treatment')} /></span>
        <Textarea
          label={t('records.plan')}
          placeholder={psychiatric ? t('records.psychiatryTreatmentHint') : therapy ? t('records.therapyPlanHint') : undefined}
          {...form.register('treatment')}
        />
      </div>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button variant="secondary" onClick={() => onDone()}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={save.isPending}>{save.isPending ? t('common.saving') : t('common.save')}</Button>
      </div>
    </form>
  )
}
