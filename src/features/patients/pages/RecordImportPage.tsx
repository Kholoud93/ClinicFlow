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
import { useCanImportPatients, useCurrentClinic, useDoctors, useIsClinicalRole, useMyClinicRole } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { refreshClinicData } from '../../../lib/query-client.ts'
import { clinicApi } from '../../../services/clinic-api.ts'
import type { RecordImportAuthor, RecordImportResult, RecordImportRow } from '../../../types/record.types.ts'
import { formatDate } from '../../../utils/formatDate.ts'
import { fullName } from '../../../utils/people.ts'
import { examinationsApi } from '../../../services/examinations-api.ts'
import type { ExamImportRow } from '../../../types/examination.types.ts'
import { backupExamRows, backupNoteRows, isBackupExams, isBackupNotes } from '../utils/dentolize-backup.ts'
import { downloadCsv, toCsv } from '../utils/export.ts'
import { headerKey } from '../utils/import-columns.ts'
import { readSpreadsheet, SpreadsheetError } from '../utils/spreadsheet.ts'

type Field = Exclude<keyof RecordImportRow, 'line'>

/** Column names other systems use for a note's parts (Dentolize's "السجلات الطبية" export first). */
const ALIASES: Record<Field, string[]> = {
  text: ['تفاصيل', 'details', 'notes', 'note', 'text', 'الملاحظات', 'ملاحظات', 'النص', 'المحتوى'],
  patientName: ['المريض', 'patient', 'patient name', 'اسم المريض'],
  fileNumber: ['رقم ملف المريض', 'رقم الملف المخصص للمريض', 'رقم الملف', 'file number', 'file no', 'mrn'],
  phone: ['رقم الهاتف', 'الهاتف', 'phone', 'mobile', 'الموبايل'],
  date: ['تم الإنشاء', 'created', 'created at', 'date', 'التاريخ', 'تاريخ الزيارة'],
  author: ['تم الإنشاء بواسطة', 'created by', 'author', 'doctor', 'clinician', 'الطبيب', 'الكاتب'],
}
const LOOKUP = new Map<string, Field>(
  (Object.entries(ALIASES) as [Field, string[]][]).flatMap(([field, names]) => names.map((name) => [headerKey(name), field] as const)),
)

/**
 * Words a header contains, for names spelled another way ("التفاصيل", "رقم التليفون", "Mobile No.").
 * Checked in this order, so "رقم ملف المريض" is a file number and "تم الإنشاء بواسطة" an author.
 */
const KEYWORDS: [Field, string[]][] = [
  ['fileNumber', ['رقمملف', 'رقمالملف', 'ملفرقم', 'fileno', 'filenumber', 'filenum', 'mrn', 'كودالمريض', 'رقمالمريض', 'patientid', 'patientno', 'file']],
  ['phone', ['هاتف', 'تليفون', 'تلفون', 'موبايل', 'جوال', 'محمول', 'phone', 'mobile', 'tel']],
  ['author', ['بواسطه', 'createdby', 'author', 'كاتب']],
  ['date', ['تاريخ', 'date', 'انشاء', 'created', 'وقت']],
  // Before the clinician words: "ملاحظات الطبيب" is the note itself.
  ['text', ['تفاصيل', 'ملاحظ', 'note', 'detail', 'محتوي', 'وصف', 'text']],
  ['author', ['doctor', 'طبيب', 'دكتور', 'clinician', 'معالج']],
  ['patientName', ['اسمالمريض', 'المريض', 'patient', 'الاسم', 'name']],
].map(([field, words]) => [field as Field, (words as string[]).map(headerKey)])

function fieldFor(header: string): Field | null {
  const key = headerKey(header)
  // A birth date is not when the note was written.
  if (!key || key.includes('ميلاد') || key.includes('birth')) return null
  return LOOKUP.get(key) ?? KEYWORDS.find(([, words]) => words.some((word) => key.includes(word)))?.[0] ?? null
}

const BATCH = 250
// An examination holds many sections: fewer at a time.
const EXAM_BATCH = 100
const MAX_ROWS = 20_000
const SHOWN_ISSUES = 300
const HEADER_ROWS = 30

/** The file's own column names (its fullest early row), to show when none of them fit. */
function headerGuess(table: string[][]) {
  const early = table.slice(0, HEADER_ROWS)
  const fullest = early.reduce<string[]>((best, row) => (row.filter(Boolean).length > best.filter(Boolean).length ? row : best), [])
  return fullest.filter(Boolean).slice(0, 15).join('، ')
}

function parseTable(table: string[][]) {
  for (let index = 0; index < Math.min(table.length, HEADER_ROWS); index += 1) {
    const fields: (Field | null)[] = []
    for (const header of table[index]) {
      const field = fieldFor(header)
      // Each part from its first column only.
      fields.push(field && !fields.includes(field) ? field : null)
    }
    if (!fields.includes('text') || !(fields.includes('fileNumber') || fields.includes('phone'))) continue
    const rows: RecordImportRow[] = []
    table.slice(index + 1).forEach((cells, offset) => {
      if (!cells.some(Boolean)) return
      const row: RecordImportRow = { line: index + offset + 2 }
      fields.forEach((field, column) => {
        if (field && cells[column] && !row[field]) row[field] = cells[column].slice(0, field === 'text' ? 20_000 : 200)
      })
      rows.push(row)
    })
    return rows
  }
  return null
}

type ImportRows = { exams: false; list: RecordImportRow[] } | { exams: true; list: ExamImportRow[] }

const sendBatch = (rows: ImportRows, start: number, authors: RecordImportAuthor[], dryRun: boolean) =>
  rows.exams
    ? examinationsApi.importRows(rows.list.slice(start, start + EXAM_BATCH), authors, dryRun)
    : clinicApi.importRecords(rows.list.slice(start, start + BATCH), authors, dryRun)

/** Sends the rows a batch at a time (notes can be long) and adds the answers up. */
async function runInBatches(rows: ImportRows, authors: RecordImportAuthor[], dryRun: boolean, onProgress: (done: number) => void) {
  const total: RecordImportResult = { dryRun, total: 0, ready: 0, created: 0, duplicates: 0, skipped: 0, authors: [], rows: [] }
  const authorCounts = new Map<string, RecordImportResult['authors'][number]>()
  const size = rows.exams ? EXAM_BATCH : BATCH
  for (let start = 0; start < rows.list.length; start += size) {
    const part = await sendBatch(rows, start, authors, dryRun)
    total.total += part.total
    total.ready += part.ready
    total.created += part.created
    total.duplicates += part.duplicates
    total.skipped += part.skipped
    total.rows.push(...part.rows)
    for (const author of part.authors) {
      const entry = authorCounts.get(author.name)
      if (entry) entry.count += author.count
      else authorCounts.set(author.name, { ...author })
    }
    onProgress(Math.min(start + size, rows.list.length))
  }
  total.authors = [...authorCounts.values()].sort((a, b) => b.count - a.count)
  return total
}

/** Brings clinical notes exported from another system into the matching patients' files. */
export function RecordImportPage() {
  const { t, i18n } = useTranslation()
  const role = useMyClinicRole()
  const canImport = useCanImportPatients()
  const clinical = useIsClinicalRole()
  const allowed = canImport && clinical
  const doctors = useDoctors()
  const clinic = useCurrentClinic()
  const input = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState('')
  const [rows, setRows] = useState<ImportRows>({ exams: false, list: [] })
  const [fileError, setFileError] = useState('')
  const [authors, setAuthors] = useState<RecordImportAuthor[]>([])
  const [preview, setPreview] = useState<RecordImportResult | null>(null)
  const [done, setDone] = useState<RecordImportResult | null>(null)
  const [busy, setBusy] = useState<'' | 'check' | 'import'>('')
  const [progress, setProgress] = useState(0)

  if (role && !allowed) {
    return <EmptyState title={t('patients.import.forbiddenTitle')} description={t('recordImport.forbidden')} />
  }

  async function check(list: ImportRows, mapping: RecordImportAuthor[]) {
    setBusy('check')
    setProgress(0)
    try {
      const result = await runInBatches(list, mapping, true, setProgress)
      setPreview(result)
      // The server's guesses fill the author list; a doctor already chosen for a name stays.
      setAuthors(result.authors.map(({ name, doctorId }) => mapping.find((item) => item.name === name) ?? { name, doctorId }))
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
      // A Dentolize backup comes as several tables chosen together; any other export is one file.
      const timeZone = clinic.data?.timezone || 'Africa/Cairo'
      const exams = tables.some(isBackupExams)
      const backup = exams || tables.some(isBackupNotes)
      const list = exams ? backupExamRows(tables, timeZone) : backup ? backupNoteRows(tables, timeZone) : parseTable(tables[0])
      if (!list) return setFileError(exams ? t('recordImport.needExamTables') : backup ? t('recordImport.needPatients') : t('recordImport.noHeaders', { columns: headerGuess(tables[0]) }))
      if (list.length === 0) return setFileError(t('patients.import.fileErrors.empty'))
      if (list.length > MAX_ROWS) return setFileError(t('patients.import.tooMany', { count: list.length, max: MAX_ROWS }))
      const parsed = (exams ? { exams: true, list } : { exams: false, list }) as ImportRows
      setFileName(files.map((file) => file.name).join('، '))
      setRows(parsed)
      // Doctors already chosen for names (e.g. before choosing the files again) are kept.
      await check(parsed, authors.filter((item) => item.doctorId))
    } catch (error) {
      setFileError(t(`patients.import.fileErrors.${error instanceof SpreadsheetError ? error.code : 'read'}`))
    } finally {
      if (input.current) input.current.value = ''
    }
  }

  function chooseDoctor(name: string, doctorId: string) {
    const next = authors.map((item) => (item.name === name ? { name, doctorId: doctorId || null } : item))
    setAuthors(next)
    void check(rows, next)
  }

  async function confirm() {
    setBusy('import')
    setProgress(0)
    try {
      const result = await runInBatches(rows, authors, false, setProgress)
      setDone(result)
      await refreshClinicData()
      toast.success(t(rows.exams ? 'recordImport.examDoneToast' : 'recordImport.doneToast', { count: result.created }))
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('common.errorMessage')))
    } finally {
      setBusy('')
    }
  }

  const shown = done ?? preview
  const issues = shown?.rows.filter((row) => row.status !== 'ready' && row.status !== 'created') ?? []
  const count = (status: string) => shown?.rows.filter((row) => row.status === status).length ?? 0

  function downloadSkipped() {
    downloadCsv(
      'skipped-notes.csv',
      toCsv([
        [t('patients.import.line'), t('recordImport.patient'), t('recordImport.fileNumber'), t('common.date'), t('recordImport.author'), t('patients.import.reason')],
        ...issues.map((row) => [row.line, row.patientName, row.fileNumber ? `#${row.fileNumber}` : '', row.date, row.author, t(`recordImport.status.${row.status}`)]),
      ]),
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs items={[{ label: t('nav.patients'), to: '/app/patients' }, { label: t('recordImport.title') }]} />
        <PageHeader title={t('recordImport.title')} description={t('recordImport.description')} />
      </div>

      {!done ? (
        <section className={`${cardClass} space-y-4 p-5`}>
          <ol className="list-decimal space-y-1 ps-5 text-sm text-slate-600 dark:text-slate-300">
            <li>{t('recordImport.how1')}</li>
            <li>{t('recordImport.how2')}</li>
            <li>{t('recordImport.how3')}</li>
          </ol>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => input.current?.click()} disabled={busy !== ''}>
              {busy === 'check' ? t('recordImport.checking', { done: progress, total: rows.list.length }) : fileName ? t('patients.import.chooseAnother') : t('patients.import.choose')}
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
                <bdi>{fileName}</bdi> · {t(rows.exams ? 'recordImport.examCount' : 'recordImport.rowCount', { count: rows.list.length })}
              </span>
            ) : null}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('recordImport.privacy')}</p>
          {fileError ? <p role="alert" className="text-sm text-rose-600">{fileError}</p> : null}
        </section>
      ) : null}

      {preview && !done && authors.length > 0 ? (
        <section className={`${cardClass} space-y-3 p-5`}>
          <h2 className="text-base font-semibold">{t('recordImport.authorsTitle')}</h2>
          <p className="text-sm text-slate-500">{t('recordImport.authorsHint')}</p>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {authors.map((author) => (
              <li key={author.name} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <span className="text-sm">
                  <bdi className="font-medium">{author.name}</bdi>
                  <span className="ms-2 text-slate-500">{t('recordImport.noteCount', { count: preview.authors.find((item) => item.name === author.name)?.count ?? 0 })}</span>
                </span>
                <Select
                  label={t('recordImport.authorFor', { name: author.name })}
                  hideLabel
                  className="w-full sm:w-64"
                  value={author.doctorId ?? ''}
                  error={author.doctorId ? undefined : t('recordImport.chooseDoctor')}
                  disabled={busy !== ''}
                  onChange={(event) => chooseDoctor(author.name, event.target.value)}
                  options={(doctors.data ?? []).filter((doctor) => !doctor.deleted).map((doctor) => ({ value: doctor.id, label: fullName(doctor) }))}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {shown ? (
        <section className="space-y-4">
          {done ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
              <h2 className="text-lg font-semibold">{t(rows.exams ? 'recordImport.examDoneTitle' : 'recordImport.doneTitle', { count: done.created })}</h2>
              <p className="mt-1 text-sm">{t(rows.exams ? 'recordImport.examDoneHint' : 'recordImport.doneHint')}</p>
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className={`${cardClass} p-4`}>
              <p className="text-sm text-slate-500">{done ? t('recordImport.created') : t('recordImport.ready')}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{done ? done.created : shown.ready}</p>
            </div>
            <div className={`${cardClass} p-4`}>
              <p className="text-sm text-slate-500">{t('recordImport.status.duplicate')}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{shown.duplicates}</p>
            </div>
            <div className={`${cardClass} p-4`}>
              <p className="text-sm text-slate-500">{t('recordImport.status.no-patient')}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{count('no-patient') + count('shared-phone')}</p>
            </div>
            <div className={`${cardClass} p-4`}>
              <p className="text-sm text-slate-500">{t('recordImport.otherSkipped')}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{count('no-author') + count('not-yours') + count('empty')}</p>
            </div>
          </div>

          {issues.length > 0 ? (
            <div className={`${cardClass} p-5`}>
              <h2 className="mb-3 text-base font-semibold">{t('recordImport.issuesTitle')}</h2>
              <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {issues.slice(0, SHOWN_ISSUES).map((row) => (
                  <li key={row.line} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:gap-4">
                    <span className="w-20 shrink-0 text-slate-500 tabular-nums">{t('patients.import.lineNumber', { line: row.line })}</span>
                    <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
                      <bdi className="font-medium">{row.patientName || '—'}</bdi>
                      {row.fileNumber ? <span className="text-slate-500">#{row.fileNumber}</span> : null}
                      {row.date ? <span className="text-slate-500">{formatDate(row.date, i18n.language)}</span> : null}
                      {row.author ? <bdi className="text-slate-500">{row.author}</bdi> : null}
                    </span>
                    <Badge tone={row.status === 'duplicate' ? 'info' : 'warning'}>{t(`recordImport.status.${row.status}`)}</Badge>
                  </li>
                ))}
              </ul>
              {issues.length > SHOWN_ISSUES ? <p className="mt-2 text-sm text-slate-500">{t('patients.import.moreIssues', { count: issues.length - SHOWN_ISSUES })}</p> : null}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {done ? (
              <>
                <Link to="/app/patients" className={buttonClassName('primary')}>{t('patients.import.toPatients')}</Link>
                {issues.length ? <Button variant="secondary" onClick={downloadSkipped}>{t('patients.import.downloadSkipped')}</Button> : null}
              </>
            ) : (
              <>
                <Button onClick={() => void confirm()} disabled={busy !== '' || shown.ready === 0}>
                  {busy === 'import' ? t('recordImport.importing', { done: progress, total: rows.list.length }) : t(rows.exams ? 'recordImport.examConfirm' : 'recordImport.confirm', { count: shown.ready })}
                </Button>
                {issues.length ? <Button variant="secondary" onClick={downloadSkipped}>{t('patients.import.downloadSkipped')}</Button> : null}
              </>
            )}
          </div>
        </section>
      ) : null}
    </div>
  )
}
