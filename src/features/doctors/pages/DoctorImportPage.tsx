import { ArrowRight } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { Breadcrumbs } from '../../../components/shared/Breadcrumbs.tsx'
import { Badge, type BadgeTone } from '../../../components/ui/Badge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { buttonClassName, cardClass } from '../../../components/ui/styles.ts'
import { useCan, useDoctorImportCheck, useImportDoctors, useMyClinicRole, useSpecialties } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import {
  doctorImportFields,
  type DoctorImportField,
  type DoctorImportResult,
  type DoctorImportRow,
  type DoctorImportRowResult,
} from '../../../types/doctor.types.ts'
import { contentText } from '../../../utils/content.ts'
import { formatPhone } from '../../../utils/formatPhone.ts'
import { headerKey, templateCsv } from '../../patients/utils/import-columns.ts'
import { readSpreadsheet, SpreadsheetError } from '../../patients/utils/spreadsheet.ts'

const MAX_ROWS = 500
const HEADER_ROWS = 10

const ALIASES: Record<DoctorImportField, string[]> = {
  fullName: ['name', 'full name', 'doctor', 'doctor name', 'clinician', 'therapist', 'الاسم', 'الاسم بالكامل', 'الاسم الكامل', 'اسم الطبيب', 'اسم الدكتور', 'اسم المعالج', 'الطبيب', 'المعالج', 'الدكتور'],
  firstName: ['first name', 'firstname', 'الاسم الأول'],
  lastName: ['last name', 'lastname', 'surname', 'family name', 'اسم العائلة', 'الاسم الأخير'],
  specialty: ['specialty', 'speciality', 'specialization', 'department', 'التخصص', 'تخصص', 'القسم'],
  email: ['email', 'e-mail', 'mail', 'البريد', 'البريد الإلكتروني', 'الإيميل', 'ايميل'],
  phone: ['phone', 'mobile', 'phone number', 'mobile number', 'tel', 'الهاتف', 'التليفون', 'الموبايل', 'رقم الهاتف', 'رقم التليفون', 'رقم الموبايل', 'الجوال', 'رقم الجوال'],
  yearsExperience: ['experience', 'years', 'years of experience', 'الخبرة', 'سنوات الخبرة', 'عدد سنوات الخبرة'],
  bio: ['bio', 'about', 'description', 'نبذة', 'نبذه', 'الوصف', 'عن الطبيب'],
}

type RawRow = { line: number } & Partial<Record<DoctorImportField, string>>
type Column = { header: string; field: DoctorImportField | null }
type Loaded = { fileName: string; columns: Column[]; rows: RawRow[] }

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: name })
  link.click()
  URL.revokeObjectURL(url)
}

const dotClass: Record<BadgeTone, string> = {
  neutral: 'bg-slate-400',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-rose-500',
  info: 'bg-sky-500',
}

function Stat({ label, value, tone }: { label: string; value: number; tone: BadgeTone }) {
  return (
    <div className={`${cardClass} p-4`}>
      <p className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
        <span aria-hidden className={`size-2 rounded-full ${value > 0 ? dotClass[tone] : 'bg-slate-300 dark:bg-slate-700'}`} />
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-50">{value}</p>
    </div>
  )
}

/** Adds a list of doctors and therapists from a spreadsheet, with a preview first. */
export function DoctorImportPage() {
  const { t, i18n } = useTranslation()
  const role = useMyClinicRole()
  const allowed = useCan('catalog.edit')
  const specialties = useSpecialties()
  const check = useDoctorImportCheck()
  const run = useImportDoctors()
  const input = useRef<HTMLInputElement>(null)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [fallback, setFallback] = useState('')
  const [reading, setReading] = useState(false)
  const [fileError, setFileError] = useState('')
  const [done, setDone] = useState<DoctorImportResult | null>(null)

  // Header text -> field: the aliases plus the template's own headers in both languages.
  const lookup = useMemo(() => {
    const map = new Map<string, DoctorImportField>()
    for (const [field, names] of Object.entries(ALIASES) as [DoctorImportField, string[]][]) {
      for (const name of names) map.set(headerKey(name), field)
    }
    for (const language of ['en', 'ar']) {
      const translate = i18n.getFixedT(language)
      for (const field of doctorImportFields) map.set(headerKey(translate(`doctors.import.fields.${field}`)), field)
    }
    return map
  }, [i18n])

  // A specialty written in the file matches the clinic's by its name in either language.
  const specialtyByName = useMemo(() => {
    const map = new Map<string, string>()
    const languages = ['ar', 'en'].map((language) => i18n.getFixedT(language))
    for (const item of specialties.data ?? []) {
      map.set(headerKey(item.name), item.id)
      if (item.nameKey) for (const translate of languages) map.set(headerKey(translate(item.nameKey)), item.id)
    }
    return map
  }, [i18n, specialties.data])

  const specialtyOptions = useMemo(
    () => (specialties.data ?? []).filter((item) => item.active).map((item) => ({ value: item.id, label: contentText(t, item.nameKey, item.name) })),
    [specialties.data, t],
  )

  if (role && !allowed) {
    return <EmptyState title={t('doctors.import.forbiddenTitle')} description={t('doctors.import.forbidden')} />
  }

  function payload(rows: RawRow[], defaultSpecialty: string): DoctorImportRow[] {
    return rows.map(({ specialty, ...rest }) => {
      const specialtyId = (specialty ? specialtyByName.get(headerKey(specialty)) : undefined) ?? defaultSpecialty
      return specialtyId ? { ...rest, specialtyId } : rest
    })
  }

  const preview = check.data
  const shown = done ?? preview
  const issues = shown?.rows.filter((row) => row.status === 'invalid' || row.status === 'duplicate' || row.warnings.length > 0) ?? []
  const fieldLabel = (field: DoctorImportField) => t(`doctors.import.fields.${field}`)
  const issueText = (row: DoctorImportRowResult) => {
    if (row.status === 'invalid') return row.errors.map((code) => t(`doctors.import.errors.${code}`)).join(' · ')
    if (row.status === 'duplicate') return t(`doctors.import.duplicate.${row.duplicateOf || 'existing'}`)
    return row.warnings.map((code) => t(`doctors.import.warnings.${code}`)).join(' · ')
  }

  async function onFile(file: File | undefined) {
    if (!file) return
    setFileError('')
    setLoaded(null)
    setDone(null)
    check.reset()
    setReading(true)
    try {
      const table = await readSpreadsheet(file)
      const columnsOf = (cells: string[]): Column[] => cells.map((header) => ({ header, field: lookup.get(headerKey(header)) ?? null }))
      const headerIndex = table.slice(0, HEADER_ROWS).findIndex((cells) => {
        const fields = columnsOf(cells).map((column) => column.field)
        return (fields.includes('fullName') || fields.includes('firstName')) && (fields.includes('email') || fields.includes('phone'))
      })
      if (headerIndex < 0) {
        const columns = (table.find((cells) => cells.some(Boolean)) ?? []).filter(Boolean).join('، ')
        setFileError(t('doctors.import.noHeaders', { columns: columns || '—' }))
        return
      }
      const columns = columnsOf(table[headerIndex])
      const rows: RawRow[] = []
      table.slice(headerIndex + 1).forEach((cells, offset) => {
        if (!cells.some(Boolean)) return
        const row: RawRow = { line: headerIndex + offset + 2 }
        columns.forEach(({ field }, index) => {
          if (field && cells[index] && !row[field]) row[field] = cells[index].slice(0, 2000)
        })
        rows.push(row)
      })
      if (rows.length === 0) {
        setFileError(t('doctors.import.empty'))
        return
      }
      if (rows.length > MAX_ROWS) {
        setFileError(t('doctors.import.tooMany', { count: rows.length, max: MAX_ROWS }))
        return
      }
      setLoaded({ fileName: file.name, columns, rows })
      check.mutate(payload(rows, fallback))
    } catch (error) {
      setFileError(t(`patients.import.fileErrors.${error instanceof SpreadsheetError ? error.code : 'read'}`))
    } finally {
      setReading(false)
      if (input.current) input.current.value = ''
    }
  }

  function changeFallback(value: string) {
    setFallback(value)
    if (loaded && !done) check.mutate(payload(loaded.rows, value))
  }

  function startOver() {
    setLoaded(null)
    setDone(null)
    setFileError('')
    check.reset()
    run.reset()
  }

  function confirmImport() {
    if (!loaded) return
    run.mutate(payload(loaded.rows, fallback), {
      onSuccess: (result) => {
        setDone(result)
        toast.success(t('doctors.import.doneToast', { count: result.created }))
      },
      onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
    })
  }

  function downloadSkipped(result: DoctorImportResult) {
    const header = [t('doctors.import.line'), fieldLabel('firstName'), fieldLabel('lastName'), fieldLabel('email'), fieldLabel('phone'), t('doctors.import.reason')]
    const lines = result.rows
      .filter((row) => row.status === 'invalid' || row.status === 'duplicate')
      .map((row) => [String(row.line), row.firstName, row.lastName, row.email, row.phone, issueText(row)])
    download('skipped-clinicians.csv', templateCsv(header) + lines.map((cells) => templateCsv(cells).slice(1)).join(''))
  }

  const matched = loaded?.columns.filter((column) => column.field) ?? []
  const ignored = loaded?.columns.filter((column) => !column.field && column.header) ?? []
  const busy = reading || check.isPending || run.isPending

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: t('nav.doctors'), to: '/app/doctors' }, { label: t('doctors.import.title') }]} />
        <PageHeader title={t('doctors.import.title')} />
      </div>

      {!done ? (
        <section className={`${cardClass} space-y-4 p-5`}>
          <div className="max-w-sm">
            <Select
              label={t('doctors.import.defaultSpecialty')}
              value={fallback}
              onChange={(event) => changeFallback(event.target.value)}
              options={[{ value: '', label: t('doctors.import.noDefault') }, ...specialtyOptions]}
              disabled={busy}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => input.current?.click()} disabled={busy}>
              {reading || check.isPending ? t('doctors.import.checking') : loaded ? t('doctors.import.chooseAnother') : t('doctors.import.choose')}
            </Button>
            <Button variant="secondary" onClick={() => download('clinicians-template.csv', templateCsv(['fullName', 'specialty', 'email', 'phone', 'yearsExperience', 'bio'].map((field) => fieldLabel(field as DoctorImportField))))}>
              {t('doctors.import.template')}
            </Button>
            <input
              ref={input}
              type="file"
              accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              aria-label={t('doctors.import.choose')}
              onChange={(event) => void onFile(event.target.files?.[0])}
            />
          </div>
          {fileError ? <p role="alert" className="text-sm text-rose-600">{fileError}</p> : null}
          {check.isError ? <p role="alert" className="text-sm text-rose-600">{getApiErrorMessage(check.error, t('common.errorMessage'))}</p> : null}
        </section>
      ) : null}

      {loaded && !done ? (
        <section className={`${cardClass} space-y-3 p-5`}>
          <h2 className="text-base font-semibold">
            <bdi>{loaded.fileName}</bdi>
            <span className="ms-2 font-normal text-slate-500 dark:text-slate-400">{t('patients.import.rowCount', { count: loaded.rows.length })}</span>
          </h2>
          <ul className="flex flex-wrap gap-2 text-sm">
            {matched.map((column) => (
              <li key={column.header} className="flex items-center gap-1.5 rounded-lg bg-teal-50 px-2.5 py-1 text-teal-900 dark:bg-teal-950/50 dark:text-teal-100">
                <bdi>{column.header}</bdi>
                <ArrowRight aria-hidden className="size-3.5 shrink-0 rtl:rotate-180" />
                <strong>{fieldLabel(column.field as DoctorImportField)}</strong>
              </li>
            ))}
          </ul>
          {ignored.length > 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t('patients.import.ignored')}{' '}
              {ignored.map((column) => <bdi key={column.header} className="me-2 inline-block">{column.header}</bdi>)}
            </p>
          ) : null}
        </section>
      ) : null}

      {shown ? (
        <section className="space-y-4">
          {done ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
              <h2 className="text-lg font-semibold">{t('doctors.import.doneTitle', { count: done.created })}</h2>
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label={done ? t('patients.import.created') : t('patients.import.ready')} value={done ? done.created : shown.ready} tone="success" />
            <Stat label={t('patients.import.duplicates')} value={shown.duplicates} tone="info" />
            <Stat label={t('patients.import.invalid')} value={shown.invalid} tone="danger" />
          </div>

          {issues.length > 0 ? (
            <div className={`${cardClass} p-5`}>
              <h2 className="mb-3 text-base font-semibold">{t('patients.import.issuesTitle')}</h2>
              <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {issues.map((row) => (
                  <li key={row.line} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:gap-4">
                    <span className="w-20 shrink-0 text-slate-500 tabular-nums">{t('patients.import.lineNumber', { line: row.line })}</span>
                    <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
                      <bdi className="font-medium text-slate-900 dark:text-slate-50">{`${row.firstName} ${row.lastName}`.trim() || '—'}</bdi>
                      {row.email ? <span className="text-slate-500" dir="ltr">{row.email}</span> : null}
                      {row.phone ? <span className="text-slate-500" dir="ltr">{formatPhone(row.phone)}</span> : null}
                    </span>
                    <span className="flex flex-wrap items-center gap-2">
                      <Badge tone={row.status === 'invalid' ? 'danger' : row.status === 'duplicate' ? 'info' : 'warning'}>
                        {t(`doctors.import.status.${row.status === 'invalid' || row.status === 'duplicate' ? row.status : 'warning'}`)}
                      </Badge>
                      <span className="text-slate-600 dark:text-slate-300">{issueText(row)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {done ? (
              <>
                <Link to="/app/doctors" className={buttonClassName('primary')}>
                  {t('doctors.import.toDoctors')}
                </Link>
                {done.invalid + done.duplicates > 0 ? (
                  <Button variant="secondary" onClick={() => downloadSkipped(done)}>{t('patients.import.downloadSkipped')}</Button>
                ) : null}
                <Button variant="ghost" onClick={startOver}>{t('patients.import.another')}</Button>
              </>
            ) : (
              <>
                <Button onClick={confirmImport} disabled={!preview || preview.ready === 0 || busy}>
                  {run.isPending ? t('common.saving') : t('doctors.import.confirm', { count: preview?.ready ?? 0 })}
                </Button>
                <Button variant="ghost" onClick={startOver} disabled={run.isPending}>{t('common.cancel')}</Button>
              </>
            )}
          </div>
        </section>
      ) : null}
    </div>
  )
}
