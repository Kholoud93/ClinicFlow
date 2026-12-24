import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { Breadcrumbs } from '../../../components/shared/Breadcrumbs.tsx'
import { Badge } from '../../../components/ui/Badge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { buttonClassName, cardClass } from '../../../components/ui/styles.ts'
import { useCanImportPatients, useCurrentClinic, useDoctors, useMyClinicRole, useServices } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { refreshClinicData } from '../../../lib/query-client.ts'
import { clinicApi } from '../../../services/clinic-api.ts'
import type { AppointmentImportDoctor, AppointmentImportResult, AppointmentImportRow } from '../../../types/record.types.ts'
import { formatDate, formatTime } from '../../../utils/formatDate.ts'
import { fullName } from '../../../utils/people.ts'
import { backupAppointmentRows, isBackupAppointments } from '../utils/dentolize-backup.ts'
import { downloadCsv, toCsv } from '../utils/export.ts'
import { readSpreadsheet, SpreadsheetError } from '../utils/spreadsheet.ts'

const BATCH = 250
const SHOWN_ISSUES = 300

/** Today at the clinic, as YYYY-MM-DD. */
function clinicToday(timeZone: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

/** Sends the rows a batch at a time and adds the answers up. */
async function runInBatches(rows: AppointmentImportRow[], doctors: AppointmentImportDoctor[], dryRun: boolean, onProgress: (done: number) => void) {
  const total: AppointmentImportResult = { dryRun, total: 0, ready: 0, created: 0, duplicates: 0, skipped: 0, doctors: [], rows: [] }
  const counts = new Map<string, AppointmentImportResult['doctors'][number]>()
  for (let start = 0; start < rows.length; start += BATCH) {
    const part = await clinicApi.importAppointments(rows.slice(start, start + BATCH), doctors, dryRun)
    total.total += part.total
    total.ready += part.ready
    total.created += part.created
    total.duplicates += part.duplicates
    total.skipped += part.skipped
    total.rows.push(...part.rows)
    for (const doctor of part.doctors) {
      const entry = counts.get(doctor.name)
      if (entry) entry.count += doctor.count
      else counts.set(doctor.name, { ...doctor })
    }
    onProgress(Math.min(start + BATCH, rows.length))
  }
  total.doctors = [...counts.values()].sort((a, b) => b.count - a.count)
  return total
}

/** Brings upcoming bookings from a Dentolize backup into the schedule. */
export function AppointmentImportPage() {
  const { t, i18n } = useTranslation()
  const role = useMyClinicRole()
  const canImport = useCanImportPatients()
  const allowed = canImport && (role === 'owner' || role === 'admin')
  const doctors = useDoctors()
  const services = useServices()
  const clinic = useCurrentClinic()
  const input = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState('')
  const [rows, setRows] = useState<AppointmentImportRow[]>([])
  const [fileError, setFileError] = useState('')
  const [mapping, setMapping] = useState<AppointmentImportDoctor[]>([])
  const [preview, setPreview] = useState<AppointmentImportResult | null>(null)
  const [done, setDone] = useState<AppointmentImportResult | null>(null)
  const [busy, setBusy] = useState<'' | 'check' | 'import'>('')
  const [progress, setProgress] = useState(0)

  if (role && !allowed) {
    return <EmptyState title={t('patients.import.forbiddenTitle')} description={t('appointmentImport.forbidden')} />
  }

  async function check(list: AppointmentImportRow[], chosen: AppointmentImportDoctor[]) {
    setBusy('check')
    setProgress(0)
    try {
      const result = await runInBatches(list, chosen, true, setProgress)
      setPreview(result)
      setMapping(result.doctors.map(({ name, doctorId, serviceId }) => ({ name, doctorId, serviceId })))
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('common.errorMessage')))
    } finally {
      setBusy('')
    }
  }

  async function onFiles(files: File[]) {
    if (files.length === 0) return
    setFileError('')
    setPreview(null)
    setDone(null)
    try {
      const tables = await Promise.all(files.map((file) => readSpreadsheet(file)))
      const timeZone = clinic.data?.timezone || 'Africa/Cairo'
      if (!tables.some(isBackupAppointments)) return setFileError(t('appointmentImport.notAppointments'))
      const list = backupAppointmentRows(tables, timeZone, clinicToday(timeZone))
      if (!list) return setFileError(t('appointmentImport.needPatients'))
      if (list.length === 0) return setFileError(t('appointmentImport.noneUpcoming'))
      setFileName(files.map((file) => file.name).join('، '))
      setRows(list)
      await check(list, mapping.filter((item) => item.doctorId))
    } catch (error) {
      setFileError(t(`patients.import.fileErrors.${error instanceof SpreadsheetError ? error.code : 'read'}`))
    } finally {
      if (input.current) input.current.value = ''
    }
  }

  function choose(name: string, change: Partial<AppointmentImportDoctor>) {
    const next = mapping.map((item) => (item.name === name ? { ...item, ...change } : item))
    setMapping(next)
    void check(rows, next)
  }

  async function confirm() {
    setBusy('import')
    setProgress(0)
    try {
      const result = await runInBatches(rows, mapping, false, setProgress)
      setDone(result)
      await refreshClinicData()
      toast.success(t('appointmentImport.doneToast', { count: result.created }))
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('common.errorMessage')))
    } finally {
      setBusy('')
    }
  }

  const shown = done ?? preview
  const issues = shown?.rows.filter((row) => row.status !== 'ready' && row.status !== 'created') ?? []
  const count = (...statuses: string[]) => shown?.rows.filter((row) => statuses.includes(row.status)).length ?? 0
  const servicesFor = (doctorId: string | null) => {
    const offered = doctors.data?.find((doctor) => doctor.id === doctorId)?.serviceIds ?? []
    return (services.data ?? []).filter((service) => offered.includes(service.id))
  }

  function downloadSkipped() {
    downloadCsv(
      'skipped-appointments.csv',
      toCsv([
        [t('patients.import.line'), t('recordImport.patient'), t('recordImport.fileNumber'), t('common.date'), t('appointmentImport.time'), t('appointmentImport.doctor'), t('patients.import.reason')],
        ...issues.map((row) => [row.line, row.patientName, row.fileNumber ? `#${row.fileNumber}` : '', row.date, row.startTime, row.doctor, t(`appointmentImport.status.${row.status}`)]),
      ]),
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: t('nav.patients'), to: '/app/patients' }, { label: t('appointmentImport.title') }]} />
        <PageHeader title={t('appointmentImport.title')} />
      </div>

      {!done ? (
        <section className={`${cardClass} space-y-4 p-5`}>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => input.current?.click()} disabled={busy !== ''}>
              {busy === 'check' ? t('recordImport.checking', { done: progress, total: rows.length }) : fileName ? t('patients.import.chooseAnother') : t('patients.import.choose')}
            </Button>
            <input
              ref={input}
              type="file"
              accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              multiple
              className="sr-only"
              aria-label={t('patients.import.choose')}
              onChange={(event) => void onFiles([...(event.target.files ?? [])])}
            />
            {fileName ? (
              <span className="text-sm text-slate-500">
                <bdi>{fileName}</bdi> · {t('appointmentImport.count', { count: rows.length })}
              </span>
            ) : null}
          </div>
          {fileError ? <p role="alert" className="text-sm text-rose-600">{fileError}</p> : null}
        </section>
      ) : null}

      {preview && !done && mapping.length > 0 ? (
        <section className={`${cardClass} space-y-3 p-5`}>
          <h2 className="text-base font-semibold">{t('appointmentImport.doctorsTitle')}</h2>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {mapping.map((item) => (
              <li key={item.name} className="flex flex-col gap-3 py-3 lg:flex-row lg:items-center lg:justify-between">
                <span className="text-sm">
                  <bdi className="font-medium">{item.name}</bdi>
                  <span className="ms-2 text-slate-500">{t('appointmentImport.count', { count: preview.doctors.find((doctor) => doctor.name === item.name)?.count ?? 0 })}</span>
                </span>
                <div className="grid gap-2 sm:grid-cols-2 lg:w-[34rem]">
                  <Select
                    label={t('appointmentImport.doctorFor', { name: item.name })}
                    hideLabel
                    value={item.doctorId ?? ''}
                    error={item.doctorId ? undefined : t('recordImport.chooseDoctor')}
                    disabled={busy !== ''}
                    onChange={(event) => choose(item.name, { doctorId: event.target.value || null, serviceId: null })}
                    options={(doctors.data ?? []).filter((doctor) => !doctor.deleted).map((doctor) => ({ value: doctor.id, label: fullName(doctor) }))}
                  />
                  <Select
                    label={t('appointmentImport.serviceFor', { name: item.name })}
                    hideLabel
                    value={item.serviceId ?? ''}
                    error={item.doctorId && !item.serviceId ? t('appointmentImport.chooseService') : undefined}
                    disabled={busy !== '' || !item.doctorId}
                    onChange={(event) => choose(item.name, { serviceId: event.target.value || null })}
                    options={servicesFor(item.doctorId).map((service) => ({ value: service.id, label: service.name }))}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {shown ? (
        <section className="space-y-4">
          {done ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
              <h2 className="text-lg font-semibold">{t('appointmentImport.doneTitle', { count: done.created })}</h2>
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className={`${cardClass} p-4`}>
              <p className="text-sm text-slate-500">{done ? t('appointmentImport.created') : t('appointmentImport.ready')}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{done ? done.created : shown.ready}</p>
            </div>
            <div className={`${cardClass} p-4`}>
              <p className="text-sm text-slate-500">{t('appointmentImport.status.duplicate')}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{shown.duplicates}</p>
            </div>
            <div className={`${cardClass} p-4`}>
              <p className="text-sm text-slate-500">{t('appointmentImport.status.conflict')}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{count('conflict')}</p>
            </div>
            <div className={`${cardClass} p-4`}>
              <p className="text-sm text-slate-500">{t('recordImport.otherSkipped')}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{count('no-patient', 'shared-phone', 'no-doctor', 'no-service', 'past', 'day-off', 'closed', 'busy')}</p>
            </div>
          </div>

          {issues.length > 0 ? (
            <div className={`${cardClass} p-5`}>
              <h2 className="mb-3 text-base font-semibold">{t('appointmentImport.issuesTitle')}</h2>
              <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {issues.slice(0, SHOWN_ISSUES).map((row) => (
                  <li key={row.line} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:gap-4">
                    <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
                      <bdi className="font-medium">{row.patientName || '—'}</bdi>
                      {row.fileNumber ? <span className="text-slate-500">#{row.fileNumber}</span> : null}
                      <span className="text-slate-500 tabular-nums">{formatDate(row.date, i18n.language)} · <bdi>{formatTime(row.startTime, i18n.language)}</bdi></span>
                      {row.doctor ? <bdi className="text-slate-500">{row.doctor}</bdi> : null}
                    </span>
                    <Badge tone={row.status === 'duplicate' ? 'info' : 'warning'}>{t(`appointmentImport.status.${row.status}`)}</Badge>
                  </li>
                ))}
              </ul>
              {issues.length > SHOWN_ISSUES ? <p className="mt-2 text-sm text-slate-500">{t('patients.import.moreIssues', { count: issues.length - SHOWN_ISSUES })}</p> : null}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {done ? (
              <Link to="/app/appointments" className={buttonClassName('primary')}>{t('appointmentImport.toAppointments')}</Link>
            ) : (
              <Button onClick={() => void confirm()} disabled={busy !== '' || shown.ready === 0}>
                {busy === 'import' ? t('recordImport.importing', { done: progress, total: rows.length }) : t('appointmentImport.confirm', { count: shown.ready })}
              </Button>
            )}
            {issues.length ? <Button variant="secondary" onClick={downloadSkipped}>{t('patients.import.downloadSkipped')}</Button> : null}
          </div>
        </section>
      ) : null}
    </div>
  )
}
