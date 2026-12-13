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
import { buttonClassName, cardClass } from '../../../components/ui/styles.ts'
import { useCanImportPatients, useImportPatients, useMyClinicRole, usePatientImportCheck } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import {
  patientImportFields,
  type PatientImportField,
  type PatientImportResult,
  type PatientImportRow,
  type PatientImportRowResult,
} from '../../../types/patient.types.ts'
import { formatDate } from '../../../utils/formatDate.ts'
import { formatPhone } from '../../../utils/formatPhone.ts'
import { buildImportRows, findHeaderRow, matchColumns, templateCsv, templateFields, type ColumnMatch } from '../utils/import-columns.ts'
import { readSpreadsheet, SpreadsheetError } from '../utils/spreadsheet.ts'

const MAX_ROWS = 10_000
const SHOWN_ISSUES = 300

type Loaded = { fileName: string; columns: ColumnMatch[]; rows: PatientImportRow[] }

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

/** Moves a patient list from another system into this clinic, with a preview first. */
export function PatientImportPage() {
  const { t, i18n } = useTranslation()
  const role = useMyClinicRole()
  const allowed = useCanImportPatients()
  const check = usePatientImportCheck()
  const run = useImportPatients()
  const input = useRef<HTMLInputElement>(null)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [reading, setReading] = useState(false)
  const [fileError, setFileError] = useState('')
  const [done, setDone] = useState<PatientImportResult | null>(null)

  // The template's own headers, in both languages, always match.
  const templateHeaders = useMemo(() => {
    const entries: [string, PatientImportField][] = []
    for (const language of ['en', 'ar']) {
      const translate = i18n.getFixedT(language)
      for (const field of patientImportFields) entries.push([translate(`patients.import.fields.${field}`), field])
    }
    return Object.fromEntries(entries)
  }, [i18n])

  if (role && !allowed) {
    return <EmptyState title={t('patients.import.forbiddenTitle')} description={t('patients.import.forbidden')} />
  }

  const preview = check.data
  const issueText = (row: PatientImportRowResult) => {
    if (row.status === 'invalid') return row.errors.map((code) => t(`patients.import.errors.${code}`)).join(' · ')
    if (row.status === 'duplicate') return t(`patients.import.duplicate.${row.duplicateOf || 'existing'}`)
    return row.warnings.map((code) => t(`patients.import.warnings.${code}`)).join(' · ')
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
      const headerIndex = findHeaderRow(table, templateHeaders)
      if (headerIndex < 0) {
        setFileError(t('patients.import.noHeaders'))
        return
      }
      const columns = matchColumns(table[headerIndex], templateHeaders)
      const rows = buildImportRows(table, headerIndex, columns)
      if (rows.length === 0) {
        setFileError(t('patients.import.fileErrors.empty'))
        return
      }
      if (rows.length > MAX_ROWS) {
        setFileError(t('patients.import.tooMany', { count: rows.length, max: MAX_ROWS }))
        return
      }
      setLoaded({ fileName: file.name, columns, rows })
      check.mutate(rows)
    } catch (error) {
      setFileError(t(`patients.import.fileErrors.${error instanceof SpreadsheetError ? error.code : 'read'}`))
    } finally {
      setReading(false)
      if (input.current) input.current.value = ''
    }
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
    run.mutate(loaded.rows, {
      onSuccess: (result) => {
        setDone(result)
        toast.success(t('patients.import.doneToast', { count: result.created }))
      },
      onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
    })
  }

  function downloadSkipped(result: PatientImportResult) {
    const header = [t('patients.import.line'), t('patients.import.fields.firstName'), t('patients.import.fields.lastName'), t('patients.import.fields.phone'), t('patients.import.reason')]
    const lines = result.rows
      .filter((row) => row.status === 'invalid' || row.status === 'duplicate')
      .map((row) => [String(row.line), row.firstName, row.lastName, row.phone, issueText(row)])
    download('skipped-patients.csv', templateCsv(header) + lines.map((cells) => templateCsv(cells).slice(1)).join(''))
  }

  const fieldLabel = (field: PatientImportField) => t(`patients.import.fields.${field}`)
  const matched = loaded?.columns.filter((column) => column.field) ?? []
  const ignored = loaded?.columns.filter((column) => !column.field && column.header) ?? []
  const shown = done ?? preview
  const issues = shown?.rows.filter((row) => row.status === 'invalid' || row.status === 'duplicate' || row.warnings.length > 0) ?? []

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: t('nav.patients'), to: '/app/patients' }, { label: t('patients.import.title') }]} />
        <PageHeader title={t('patients.import.title')} description={t('patients.import.description')} />
      </div>

      {/* Step 1: the file */}
      {!done ? (
        <section className={`${cardClass} space-y-4 p-5`}>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">{t('patients.import.howTitle')}</h2>
              <ol className="list-decimal space-y-1 ps-5">
                <li>{t('patients.import.how1')}</li>
                <li>{t('patients.import.how2')}</li>
                <li>{t('patients.import.how3')}</li>
              </ol>
            </div>
            <div className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">{t('patients.import.rulesTitle')}</h2>
              <ul className="list-disc space-y-1 ps-5">
                <li>{t('patients.import.ruleRequired')}</li>
                <li>{t('patients.import.ruleDate')}</li>
                <li>{t('patients.import.ruleDuplicates')}</li>
                <li>{t('patients.import.ruleIncomplete')}</li>
              </ul>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => input.current?.click()} disabled={reading || check.isPending || run.isPending}>
              {reading || check.isPending ? t('patients.import.checking') : loaded ? t('patients.import.chooseAnother') : t('patients.import.choose')}
            </Button>
            <Button variant="secondary" onClick={() => download('patients-template.csv', templateCsv(templateFields.map(fieldLabel)))}>
              {t('patients.import.template')}
            </Button>
            <input
              ref={input}
              type="file"
              accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              aria-label={t('patients.import.choose')}
              onChange={(event) => void onFile(event.target.files?.[0])}
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('patients.import.privacy')}</p>
          {fileError ? <p role="alert" className="text-sm text-rose-600">{fileError}</p> : null}
          {check.isError ? <p role="alert" className="text-sm text-rose-600">{getApiErrorMessage(check.error, t('common.errorMessage'))}</p> : null}
        </section>
      ) : null}

      {/* Step 2: what was understood from the file */}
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
                <strong>{fieldLabel(column.field as PatientImportField)}</strong>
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

      {/* Step 3: the preview, then the result */}
      {shown ? (
        <section className="space-y-4">
          {done ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
              <h2 className="text-lg font-semibold">{t('patients.import.doneTitle', { count: done.created })}</h2>
              {done.incomplete > 0 ? <p className="mt-1 text-sm">{t('patients.import.doneIncomplete', { count: done.incomplete })}</p> : null}
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label={done ? t('patients.import.created') : t('patients.import.ready')} value={done ? done.created : shown.ready} tone="success" />
            <Stat label={t('patients.import.duplicates')} value={shown.duplicates} tone="info" />
            <Stat label={t('patients.import.invalid')} value={shown.invalid} tone="danger" />
            <Stat label={t('patients.import.incompleteCount')} value={shown.incomplete} tone="warning" />
          </div>

          {issues.length > 0 ? (
            <div className={`${cardClass} p-5`}>
              <h2 className="mb-3 text-base font-semibold">{t('patients.import.issuesTitle')}</h2>
              <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {issues.slice(0, SHOWN_ISSUES).map((row) => (
                  <li key={row.line} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:gap-4">
                    <span className="w-20 shrink-0 text-slate-500 tabular-nums">{t('patients.import.lineNumber', { line: row.line })}</span>
                    <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
                      <bdi className="font-medium text-slate-900 dark:text-slate-50">{`${row.firstName} ${row.lastName}`.trim() || '—'}</bdi>
                      {row.phone ? <span className="text-slate-500" dir="ltr">{formatPhone(row.phone)}</span> : null}
                      {row.dateOfBirth ? <span className="text-slate-500">{formatDate(row.dateOfBirth, i18n.language)}</span> : null}
                    </span>
                    <span className="flex flex-wrap items-center gap-2">
                      <Badge tone={row.status === 'invalid' ? 'danger' : row.status === 'duplicate' ? 'info' : 'warning'}>
                        {t(`patients.import.status.${row.status === 'invalid' || row.status === 'duplicate' ? row.status : 'warning'}`)}
                      </Badge>
                      <span className="text-slate-600 dark:text-slate-300">{issueText(row)}</span>
                    </span>
                  </li>
                ))}
              </ul>
              {issues.length > SHOWN_ISSUES ? (
                <p className="mt-2 text-sm text-slate-500">{t('patients.import.moreIssues', { count: issues.length - SHOWN_ISSUES })}</p>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {done ? (
              <>
                <Link to="/app/patients" className={buttonClassName('primary')}>
                  {t('patients.import.toPatients')}
                </Link>
                {done.invalid + done.duplicates > 0 ? (
                  <Button variant="secondary" onClick={() => downloadSkipped(done)}>{t('patients.import.downloadSkipped')}</Button>
                ) : null}
                <Button variant="ghost" onClick={startOver}>{t('patients.import.another')}</Button>
              </>
            ) : (
              <>
                <Button onClick={confirmImport} disabled={!preview || preview.ready === 0 || run.isPending}>
                  {run.isPending ? t('common.saving') : t('patients.import.confirm', { count: preview?.ready ?? 0 })}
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
