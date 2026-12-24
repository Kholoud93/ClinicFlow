import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { useAssignPackage, useCan, useCreateSeries, useCurrentClinic, useIsClinicalRole, useSaveAppointment } from '../../../hooks/use-clinic.ts'
import { useAestheticClinic } from '../../../hooks/use-specialty-tools.ts'
import { VisitPackage } from './VisitPackage.tsx'
import { useVisitPackage } from '../utils/visit-package.ts'
import { useContracts, useCoverage } from '../../../hooks/use-contracts.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { appointmentModes, appointmentStatuses, depositMethods, repeatOptions, repeatUnits, type Appointment, type AppointmentFormValues, visitTypes } from '../../../types/appointment.types.ts'
import type { ClinicService } from '../../../types/catalog.types.ts'
import type { Doctor } from '../../../types/doctor.types.ts'
import type { Patient } from '../../../types/patient.types.ts'
import { contentText } from '../../../utils/content.ts'
import { fieldError } from '../../../utils/forms.ts'
import { fullName } from '../../../utils/people.ts'
import { buildSlots, buildTestSlots } from '../../../utils/slots.ts'
import { isTest, isTestService } from '../../../utils/service-kind.ts'
import { servicePriceLabel } from '../../../utils/service-price.ts'
import { formatDate, formatMoney, formatTime, clinicTodayIso, clinicWallNow } from '../../../utils/formatDate.ts'

const schema = z.object({
  patientId: z.string().min(1, 'required'),
  // Left empty only for a test, which is booked without a clinician.
  doctorId: z.string(),
  serviceId: z.string().min(1, 'required'),
  date: z.string().min(1, 'required'),
  time: z.string().min(1, 'slot'),
  status: z.enum(['pending', 'confirmed', 'arrived', 'in-session', 'completed', 'cancelled', 'no-show']),
  source: z.enum(['reception', 'online']),
  reason: z.string(),
  mode: z.enum(appointmentModes),
  visitType: z.enum(['', ...visitTypes]),
  meetingUrl: z.string().trim().refine((value) => value === '' || /^https?:\/\/\S+$/i.test(value), 'url'),
  repeatEvery: z.enum(repeatOptions),
  repeatCount: z.number().int().min(2, 'repeatCount').max(12, 'repeatCount'),
  repeatInterval: z.number().int().min(1, 'min').max(365, 'max').or(z.nan()).optional(),
  repeatUnit: z.enum(repeatUnits).optional(),
  contractId: z.string(),
  approvalNumber: z.string().trim().max(60),
  depositAmount: z.number().min(0, 'min'),
  depositMethod: z.enum(['cash', 'card', 'transfer', 'instapay', 'wallet']),
}).refine((values) => values.doctorId !== '' || values.visitType === 'test', { path: ['doctorId'], message: 'required' })
  .refine((values) => values.repeatEvery !== 'custom' || (values.repeatInterval ?? 0) >= 1, { path: ['repeatInterval'], message: 'required' })

type AppointmentFormProps = {
  appointment?: Appointment
  /** The day to start a new booking on, e.g. the day picked on the calendar. */
  initialDate?: string
  /** Who to book, e.g. a patient due for a follow-up with their clinician. */
  initialPatientId?: string
  initialDoctorId?: string
  patients: Patient[]
  doctors: Doctor[]
  services: ClinicService[]
  appointments: Appointment[]
  onSaved: () => void
  onCancel: () => void
}

const NEW_VISIT_STATUSES: string[] = ['pending', 'confirmed', 'arrived']

function toMinutes(value: string) {
  const [hours, minutes] = value.split(':').map(Number)
  return (hours ?? 0) * 60 + (minutes ?? 0)
}

export function AppointmentForm({
  appointment,
  initialDate,
  initialPatientId,
  initialDoctorId,
  patients,
  doctors,
  services,
  appointments,
  onSaved,
  onCancel,
}: AppointmentFormProps) {
  const { t, i18n } = useTranslation()
  const save = useSaveAppointment()
  const createSeries = useCreateSeries()
  const canFinish = useIsClinicalRole()
  // Taking money needs billing rights; a deposit on a booked visit is changed on the visit page.
  const canTakeDeposit = useCan('billing.edit') && !appointment
  // A new visit starts as booked, confirmed or arrived (walk-in); the later steps happen on the visit itself.
  const statuses = appointment
    ? appointmentStatuses.filter((status) => canFinish || status !== 'completed' || appointment.status === 'completed')
    : appointmentStatuses.filter((status) => NEW_VISIT_STATUSES.includes(status))
  const form = useForm<AppointmentFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      // Picked on purpose: a preselected patient is too easy to book by mistake.
      patientId: appointment?.patientId ?? initialPatientId ?? '',
      doctorId: appointment?.doctorId ?? initialDoctorId ?? doctors.find((item) => !item.deleted)?.id ?? '',
      serviceId: appointment?.serviceId ?? '',
      date: appointment?.date ?? initialDate ?? '',
      time: appointment?.time ?? '',
      status: appointment?.status ?? 'confirmed',
      source: appointment?.source ?? 'reception',
      reason: appointment ? contentText(t, appointment.reasonKey, appointment.reason) : '',
      mode: appointment?.mode ?? 'in-person',
      // '' on a new visit: the server picks first visit for a new patient, else the service's kind.
      visitType: appointment?.visitType ?? '',
      meetingUrl: appointment?.meetingUrl ?? '',
      repeatEvery: '',
      repeatCount: 6,
      repeatInterval: Number.NaN,
      repeatUnit: 'week',
      contractId: appointment ? appointment.contractId ?? '' : patients.find((item) => item.id === initialPatientId)?.contractId ?? '',
      approvalNumber: appointment?.approvalNumber ?? '',
      depositAmount: 0,
      depositMethod: 'cash',
    },
  })
  const contracts = useContracts()
  const contractOptions = (contracts.data ?? [])
    .filter((item) => item.active || item.id === appointment?.contractId)
    .map((item) => ({ value: item.id, label: item.name }))
  const contractId = useWatch({ control: form.control, name: 'contractId' })
  const serviceId = useWatch({ control: form.control, name: 'serviceId' })
  const doctorId = useWatch({ control: form.control, name: 'doctorId' })
  const date = useWatch({ control: form.control, name: 'date' })
  const time = useWatch({ control: form.control, name: 'time' })
  const mode = useWatch({ control: form.control, name: 'mode' })
  const repeatEvery = useWatch({ control: form.control, name: 'repeatEvery' })
  const repeatCount = useWatch({ control: form.control, name: 'repeatCount' })
  const depositAmount = useWatch({ control: form.control, name: 'depositAmount' })
  const doctor = doctors.find((item) => item.id === doctorId)
  const allDoctorServices = services.filter((service) => doctor?.serviceIds.includes(service.id) && (!service.deleted || service.id === appointment?.serviceId))
  // When the clinician offers both visits and psychological tests, the kind is chosen first.
  const splitKinds = allDoctorServices.some((service) => isTestService(service.name)) && allDoctorServices.some((service) => !isTestService(service.name))
  const [kind, setKind] = useState<'visit' | 'test'>(() => {
    const current = services.find((service) => service.id === appointment?.serviceId)
    return current && isTestService(current.name) ? 'test' : 'visit'
  })
  // A new booking picks visit or test first: a test is booked without a clinician,
  // at the clinic's hours, from all the clinic's tests.
  const clinic = useCurrentClinic()
  const clinicTests = services.filter((service) => !service.deleted && isTest(service))
  const askKind = !appointment && clinicTests.length > 0 && services.some((service) => !service.deleted && !isTest(service))
  const testOnly = !appointment && clinicTests.length > 0 && (kind === 'test' || !askKind)
  const doctorServices = testOnly
    ? clinicTests
    : askKind
      ? allDoctorServices.filter((service) => !isTest(service))
      : splitKinds ? allDoctorServices.filter((service) => isTestService(service.name) === (kind === 'test')) : allDoctorServices
  // A clinician who sees patients in arrival order is booked for the day: no hour to pick.
  const byArrival = !testOnly && Boolean(doctor?.byArrival)
  // A clinic with only tests books every visit as a test.
  useEffect(() => {
    if (!testOnly || form.getValues('visitType') === 'test') return
    form.setValue('visitType', 'test')
    form.setValue('doctorId', '')
  }, [testOnly, form])
  // Times are offered for as long as the chosen service lasts, as the server books them.
  const slotMinutes = services.find((item) => item.id === serviceId)?.durationMinutes ?? 30
  const allSlots = testOnly
    ? (serviceId && date ? buildTestSlots(clinic.data?.workingHours ?? [], appointments, serviceId, date, slotMinutes) : [])
    : doctor && date ? buildSlots(doctor.workingHours, byArrival ? [] : appointments, doctor.id, date, appointment?.id, slotMinutes) : []
  // Today, a time already over isn't offered (the one under way still is, for a walk-in);
  // an edited visit keeps its own time.
  const wallNow = clinicWallNow(clinic.data?.timezone)
  const nowMinutes = date === clinicTodayIso(clinic.data?.timezone) ? wallNow.getHours() * 60 + wallNow.getMinutes() : -1
  const slots = byArrival || nowMinutes < 0
    ? allSlots
    : allSlots.filter((slot) => slot === appointment?.time || toMinutes(slot) + slotMinutes > nowMinutes)
  const arrivalTime = byArrival ? slots[0] ?? '' : ''
  useEffect(() => {
    if (arrivalTime && form.getValues('time') !== arrivalTime) form.setValue('time', arrivalTime, { shouldValidate: true })
  }, [arrivalTime, form])
  const coverage = useCoverage(contractId, doctorId, serviceId, date)
  const notCovered = Boolean(contractId && coverage.data && !coverage.data.covered)
  // What the patient still owes for this visit once the deposit is in: their share under a contract, else the service price.
  const chosenService = services.find((item) => item.id === serviceId)
  // Aesthetic clinics book package sessions here: the package the patient has, or one sold with the booking.
  const aesthetic = useAestheticClinic()
  const assignPackage = useAssignPackage()
  const patientId = useWatch({ control: form.control, name: 'patientId' })
  const [sellId, setSellId] = useState('')
  const visitPackage = useVisitPackage(patientId, chosenService, clinic.data?.timezone)
  const withPackages = aesthetic && !appointment && !testOnly
  const sellingId = withPackages && !visitPackage.held && visitPackage.forSale.some((item) => item.id === sellId) ? sellId : ''
  // A visit paid from a package takes no deposit.
  const fromPackage = withPackages && (Boolean(visitPackage.held) || Boolean(sellingId))
  const pending = save.isPending || createSeries.isPending || assignPackage.isPending
  const visitPrice = chosenService
    ? contractId && coverage.data?.covered ? coverage.data.price - coverage.data.contractShare : chosenService.price
    : null

  async function onSubmit(input: AppointmentFormValues) {
    const values = fromPackage ? { ...input, depositAmount: 0 } : input
    if (sellingId) {
      try {
        await assignPackage.mutateAsync({ packageId: sellingId, patientId: values.patientId, purchasedOn: clinicTodayIso(clinic.data?.timezone) })
        setSellId('')
        toast.success(t('appointments.package.sold'))
      } catch (error) {
        toast.error(getApiErrorMessage(error, t('common.errorMessage')))
        return
      }
    }
    if (!appointment && values.repeatEvery && !testOnly) {
      createSeries.mutate(values, {
        onSuccess: (result) => {
          toast.success(t('appointments.seriesBooked', { count: result.created.length }))
          if (result.depositRefused) toast.warning(t('appointments.depositNotTaken'), { duration: 10_000 })
          if (result.skipped.length > 0) {
            toast.warning(
              t('appointments.seriesSkipped', {
                dates: result.skipped.map((item) => formatDate(item.date, i18n.language)).join('، '),
              }),
              { duration: 10_000 },
            )
          }
          onSaved()
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('appointments.noSlots'))),
      })
      return
    }
    save.mutate(
      { values, id: appointment?.id },
      {
        onSuccess: (result) => {
          toast.success(t('appointments.saved'))
          if (result.depositRefused) toast.warning(t('appointments.depositNotTaken'), { duration: 10_000 })
          onSaved()
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('appointments.noSlots'))),
      },
    )
  }

  return (
    <form className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <Select searchable label={t('common.patient')} options={[{ value: '', label: t('common.select') }, ...patients.filter((item) => !item.deleted || item.id === appointment?.patientId).map((item) => ({ value: item.id, label: fullName(item) }))]} error={fieldError(t, form.formState.errors.patientId?.message)} required {...form.register('patientId', {
        // A patient on a contract is booked through it unless the desk changes it.
        onChange: (event) => {
          if (!appointment) form.setValue('contractId', patients.find((item) => item.id === event.target.value)?.contractId ?? '')
        },
      })} />
      {askKind ? (
        <Select
          label={t('appointments.serviceKind')}
          value={kind}
          options={[{ value: 'visit', label: t('appointments.kinds.visit') }, { value: 'test', label: t('appointments.kinds.test') }]}
          onChange={(event) => {
            const next = event.target.value === 'test' ? 'test' : 'visit'
            setKind(next)
            form.setValue('serviceId', '')
            form.setValue('time', '')
            form.setValue('doctorId', next === 'test' ? '' : initialDoctorId ?? doctors.find((item) => !item.deleted)?.id ?? '')
            form.setValue('visitType', next === 'test' ? 'test' : '', { shouldDirty: true })
          }}
        />
      ) : null}
      {testOnly ? null : (
        <Select label={t('common.doctor')} options={doctors.filter((item) => !item.deleted || item.id === appointment?.doctorId).map((item) => ({ value: item.id, label: fullName(item) }))} error={fieldError(t, form.formState.errors.doctorId?.message)} required {...form.register('doctorId')} />
      )}
      {splitKinds && !askKind && !testOnly ? (
        <Select
          label={t('appointments.serviceKind')}
          value={kind}
          options={[{ value: 'visit', label: t('appointments.kinds.visit') }, { value: 'test', label: t('appointments.kinds.test') }]}
          onChange={(event) => {
            const next = event.target.value === 'test' ? 'test' : 'visit'
            setKind(next)
            const chosen = services.find((item) => item.id === serviceId)
            if (chosen && isTestService(chosen.name) !== (next === 'test')) form.setValue('serviceId', '')
            if (next === 'test') form.setValue('visitType', 'test', { shouldDirty: true })
            else if (form.getValues('visitType') === 'test') form.setValue('visitType', '', { shouldDirty: true })
          }}
        />
      ) : null}
      <Select label={t('common.service')} options={doctorServices.map((service) => ({ value: service.id, label: `${contentText(t, service.nameKey, service.name)} · ${servicePriceLabel(t, service, i18n.language)} · ${t(`appointments.modes.${service.mode}`)}` }))} error={fieldError(t, form.formState.errors.serviceId?.message)} required {...form.register('serviceId', {
        // An online service makes an online visit, and an in-clinic one an in-person visit.
        onChange: (event) => {
          const chosen = services.find((item) => item.id === event.target.value)
          if (chosen) form.setValue('mode', chosen.mode)
          if (testOnly) form.setValue('time', '')
        },
      })} />
      <Input label={t('common.date')} type="date" error={fieldError(t, form.formState.errors.date?.message)} required {...form.register('date')} />
      <div className="sm:col-span-2">
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{t('appointments.slot')}<span className="ms-0.5 text-rose-600" aria-hidden>*</span></p>
        {slots.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">{t('appointments.noSlots')}</p>
        ) : byArrival ? (
          <div className="mt-2">
            <span className="inline-block rounded-xl border border-teal-700 bg-teal-700 px-3 py-1.5 text-sm text-white">{t('appointments.byArrival')}</span>
          </div>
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

      {testOnly ? null : (
        <Select
          label={t('visitTypes.label')}
          options={[
            ...(appointment ? [] : [{ value: '', label: t('visitTypes.auto') }]),
            ...visitTypes.map((item) => ({ value: item, label: t(`visitTypes.types.${item}`) })),
          ]}
          {...form.register('visitType')}
        />
      )}
      <Select
        label={t('appointments.mode')}
        options={appointmentModes.map((item) => ({ value: item, label: t(`appointments.modes.${item}`) }))}
        {...form.register('mode')}
      />
      {mode === 'online' ? (
        <Input
          label={t('appointments.meetingUrl')}
          dir="ltr"
          type="url"
          placeholder="https://"
          hint={t('appointments.meetingUrlHint')}
          error={fieldError(t, form.formState.errors.meetingUrl?.message)}
          {...form.register('meetingUrl')}
        />
      ) : (
        <div className="hidden sm:block" />
      )}

      {contractOptions.length ? (
        <>
          <Select label={t('contracts.payer')} options={[{ value: '', label: t('contracts.cash') }, ...contractOptions]} value={contractId ?? ''} {...form.register('contractId')} />
          {contractId ? (
            <Input label={t('contracts.approvalNumber')} dir="ltr" hint={coverage.data?.requiresApproval ? t('contracts.approvalRequired') : undefined} {...form.register('approvalNumber')} />
          ) : (
            <div className="hidden sm:block" />
          )}
          {contractId && coverage.data ? (
            <p className={`text-sm sm:col-span-2 ${coverage.data.covered ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600'}`} role="status">
              {coverage.data.covered
                ? t('contracts.coveredHint', {
                    percent: coverage.data.coveragePercent,
                    share: formatMoney(coverage.data.contractShare, i18n.language, chosenService?.currency ?? 'EGP'),
                    patient: formatMoney(coverage.data.price - coverage.data.contractShare, i18n.language, chosenService?.currency ?? 'EGP'),
                  })
                : t(`contracts.problems.${coverage.data.problem}`)}
            </p>
          ) : null}
        </>
      ) : null}

      {!appointment && !testOnly ? (
        <>
          <Select
            label={t('appointments.repeat')}
            options={repeatOptions.filter((item) => item !== 'custom' || aesthetic).map((item) => ({ value: item, label: t(`appointments.repeatOptions.${item || 'none'}`) }))}
            {...form.register('repeatEvery')}
          />
          {repeatEvery === 'custom' ? (
            <div className="grid grid-cols-2 gap-3 sm:col-span-2">
              <Input
                label={t('appointments.repeatInterval')}
                type="number"
                min={1}
                max={365}
                error={fieldError(t, form.formState.errors.repeatInterval?.message)}
                {...form.register('repeatInterval', { valueAsNumber: true })}
              />
              <Select
                label={t('appointments.repeatUnit')}
                options={repeatUnits.map((item) => ({ value: item, label: t(`appointments.repeatUnits.${item}`) }))}
                {...form.register('repeatUnit')}
              />
            </div>
          ) : null}
          {repeatEvery ? (
            <Input
              label={t('appointments.repeatCount')}
              type="number"
              min={2}
              max={12}
              hint={t('appointments.repeatCountHint')}
              error={fieldError(t, form.formState.errors.repeatCount?.message)}
              {...form.register('repeatCount', { valueAsNumber: true })}
            />
          ) : (
            <div className="hidden sm:block" />
          )}
        </>
      ) : null}

      <Select
        label={t('common.status')}
        options={statuses.map((status) => ({ value: status, label: t(`status.${status}`) }))}
        {...form.register('status')}
      />
      <Select
        label={t('common.source')}
        options={['reception', 'online'].map((source) => ({ value: source, label: t(`status.${source}`) }))}
        {...form.register('source')}
      />
      {/* A deposit is in pounds; a session priced in dollars is paid directly. */}
      {withPackages && patientId && chosenService ? (
        <VisitPackage held={visitPackage.held} heldPackage={visitPackage.heldPackage} forSale={visitPackage.forSale} sellId={sellingId} onSell={setSellId} />
      ) : null}
      {canTakeDeposit && !fromPackage && services.find((item) => item.id === serviceId)?.currency !== 'USD' ? (
        <>
          <Input
            label={t('deposit.amount')}
            type="number"
            min={0}
            placeholder="0"
            hint={repeatEvery && depositAmount > 0 ? t('deposit.seriesHint', { count: repeatCount, total: formatMoney(depositAmount * repeatCount, i18n.language) }) : t('deposit.hint')}
            error={fieldError(t, form.formState.errors.depositAmount?.message)}
            {...form.register('depositAmount', { setValueAs: (value) => (value === '' ? 0 : Number(value)) })}
          />
          <Select
            label={t('deposit.method')}
            options={depositMethods.map((method) => ({ value: method, label: t(`deposit.methods.${method}`) }))}
            {...form.register('depositMethod')}
          />
          {visitPrice !== null ? (
            <Input
              label={t('deposit.remaining')}
              value={formatMoney(Math.max(visitPrice - (depositAmount || 0), 0), i18n.language)}
              readOnly
              tabIndex={-1}
            />
          ) : null}
        </>
      ) : null}
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button variant="secondary" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={pending || notCovered}>{pending ? t('common.saving') : t('common.save')}</Button>
      </div>
    </form>
  )
}
