import { ArrowDownWideNarrow, ArrowUpNarrowWide, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { SearchInput } from '../../../components/common/SearchInput.tsx'
import { Badge } from '../../../components/ui/Badge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog.tsx'
import { DateField } from '../../../components/ui/DateField.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { cardClass, controlClass } from '../../../components/ui/styles.ts'
import { useExaminations, useRemoveExamination, useSaveExamination } from '../../../hooks/use-examinations.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { ExamSection, Examination } from '../../../types/examination.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, todayIso } from '../../../utils/formatDate.ts'
import { sheetFor } from '../exam-template.ts'

const PAGE = 20

/** Everything searchable in one examination, lower-cased. */
function haystack(exam: Examination) {
  return [exam.authorName, exam.date, ...exam.sections.flatMap((section) => [section.title, section.text, ...section.fields.flatMap((field) => [field.label, field.value])])]
    .join(' ')
    .toLowerCase()
}

/** The first thing written, for the closed row. */
function preview(exam: Examination) {
  const first = exam.sections.find((section) => section.text || section.fields.length)
  if (!first) return ''
  const body = first.text || first.fields.map((field) => `${field.label}: ${field.value}`).join(' · ')
  return `${first.title}: ${body}`.replace(/\s+/g, ' ').slice(0, 220)
}

// The sheet is in English, read left to right; Arabic answers keep their own word order.
const plain = '[unicode-bidi:plaintext]'

function ExamBody({ exam }: { exam: Examination }) {
  return (
    <div dir="ltr" className="space-y-4 text-left">
      {exam.sections.map((section, index) => (
        <section key={`${section.title}-${index}`}>
          <h4 className={cn('text-sm font-semibold text-teal-800 dark:text-teal-300', plain)}>{section.title}</h4>
          {section.text ? <p className={cn('mt-1 whitespace-pre-line text-sm text-slate-800 dark:text-slate-100', plain)}>{section.text}</p> : null}
          {section.fields.length ? (
            <dl className="mt-1 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[minmax(9rem,max-content)_1fr]">
              {section.fields.map((field) => (
                <div key={field.label} className="contents">
                  <dt className={cn('text-slate-500', plain)}>{field.label}</dt>
                  <dd className={cn('whitespace-pre-line text-slate-800 dark:text-slate-100', plain)}>{field.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </section>
      ))}
    </div>
  )
}

function ExamForm({ patientId, exam, onDone }: { patientId: string; exam: Examination | null; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveExamination(patientId)
  const [date, setDate] = useState(exam?.date ?? todayIso())
  const [sheet, setSheet] = useState<ExamSection[]>(() => sheetFor(exam?.sections))

  const setText = (index: number, text: string) => setSheet((current) => current.map((section, at) => (at === index ? { ...section, text } : section)))
  const setField = (index: number, label: string, value: string) =>
    setSheet((current) => current.map((section, at) => (at === index ? { ...section, fields: section.fields.map((field) => (field.label === label ? { ...field, value } : field)) } : section)))
  const written = sheet.some((section) => section.text.trim() || section.fields.some((field) => field.value.trim()))

  return (
    <form
      className="space-y-5"
      onSubmit={async (event) => {
        event.preventDefault()
        try {
          await save.mutateAsync({ id: exam?.id, input: { date, sections: sheet } })
          toast.success(t('examinations.saved'))
          onDone()
        } catch (error) {
          toast.error(getApiErrorMessage(error, t('common.errorMessage')))
        }
      }}
    >
      <label className="flex max-w-xs flex-col gap-1.5 text-sm">
        <span className="font-medium text-slate-700 dark:text-slate-200">{t('common.date')}</span>
        <DateField aria-label={t('common.date')} value={date} max={todayIso()} required onChange={(event) => setDate(event.target.value)} />
      </label>
      {sheet.map((section, index) =>
        section.fields.length === 0 ? (
          <div key={section.title} dir="ltr" className="text-left">
            <Textarea label={section.title} className="min-h-20" dir="auto" maxLength={20_000} value={section.text} onChange={(event) => setText(index, event.target.value)} />
          </div>
        ) : (
        <fieldset key={section.title} dir="ltr" className="space-y-2 rounded-xl border border-slate-200 p-3 text-left dark:border-slate-700">
          <legend className="px-1 text-sm font-semibold text-teal-800 dark:text-teal-300">{section.title}</legend>
          {section.text ? (
            <textarea aria-label={section.title} className={cn(controlClass, 'min-h-20 resize-y')} dir="auto" maxLength={20_000} value={section.text} onChange={(event) => setText(index, event.target.value)} />
          ) : null}
          {section.fields.length ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {section.fields.map((field) => (
                <label key={field.label} className="flex flex-col gap-1 text-sm">
                  <span className="text-slate-600 dark:text-slate-300">{field.label}</span>
                  <textarea
                    dir="auto"
                    rows={1}
                    maxLength={5_000}
                    className={cn(controlClass, 'min-h-10 resize-y')}
                    value={field.value}
                    onChange={(event) => setField(index, field.label, event.target.value)}
                  />
                </label>
              ))}
            </div>
          ) : null}
        </fieldset>
        ),
      )}
      <div className="sticky -bottom-5 -mx-5 -mb-5 flex justify-end border-t border-slate-200 bg-white px-5 py-3 dark:border-slate-700 dark:bg-slate-900">
        <Button type="submit" disabled={!written || save.isPending}>{save.isPending ? t('common.saving') : t('common.save')}</Button>
      </div>
    </form>
  )
}

type ExaminationsCardProps = {
  patientId: string
  /** Whether the signed-in member may change this examination (its author, or the owner or admin). */
  canChange: (exam: Examination) => boolean
}

/** The patient's examinations: searchable, newest or oldest first, each opened in place. */
export function ExaminationsCard({ patientId, canChange }: ExaminationsCardProps) {
  const { t, i18n } = useTranslation()
  const exams = useExaminations(patientId)
  const remove = useRemoveExamination(patientId)
  const [search, setSearch] = useState('')
  const [oldestFirst, setOldestFirst] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [editing, setEditing] = useState<Examination | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Examination | null>(null)
  const [shownCount, setShownCount] = useState(PAGE)

  const items = useMemo(() => exams.data ?? [], [exams.data])
  const list = useMemo(() => {
    const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const found = words.length ? items.filter((exam) => words.every((word) => haystack(exam).includes(word))) : items
    return oldestFirst ? [...found].reverse() : found
  }, [items, search, oldestFirst])

  return (
    <section className={cn(cardClass, 'p-5')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">
          {t('examinations.heading')}
          {items.length ? <span className="ms-2 text-sm font-normal text-slate-500 tabular-nums">{items.length}</span> : null}
        </h2>
        <Button variant="secondary" onClick={() => setEditing('new')}>
          <Plus className="me-2 size-4" aria-hidden />
          {t('examinations.add')}
        </Button>
      </div>

      {items.length > 1 ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1">
            <SearchInput label={t('common.search')} value={search} onChange={setSearch} />
          </div>
          <Button variant="secondary" aria-pressed={oldestFirst} onClick={() => setOldestFirst((value) => !value)}>
            {oldestFirst ? <ArrowUpNarrowWide className="me-2 size-4" aria-hidden /> : <ArrowDownWideNarrow className="me-2 size-4" aria-hidden />}
            {oldestFirst ? t('examinations.oldestFirst') : t('examinations.newestFirst')}
          </Button>
        </div>
      ) : null}

      {exams.isError ? <p className="mt-4 text-sm text-red-600">{t('common.errorMessage')}</p> : null}
      {exams.isSuccess && !items.length ? <p className="mt-4 text-sm text-slate-500">{t('examinations.empty')}</p> : null}
      {items.length > 0 && !list.length ? <p className="mt-4 text-sm text-slate-500">{t('examinations.noMatch')}</p> : null}

      <ul className="mt-4 space-y-2">
        {list.slice(0, shownCount).map((exam) => {
          const expanded = open === exam.id
          return (
            <li key={exam.id} className="rounded-xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                aria-expanded={expanded}
                className="flex w-full items-start gap-3 p-3 text-start"
                onClick={() => setOpen(expanded ? null : exam.id)}
              >
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span className="font-medium">{formatDate(exam.date, i18n.language)}</span>
                    {exam.authorName ? <bdi className="text-slate-500">{t('examinations.by', { name: exam.authorName })}</bdi> : null}
                    {exam.imported ? <Badge tone="info">{t('examinations.imported')}</Badge> : null}
                  </span>
                  {!expanded ? <span dir="ltr" className={cn('mt-1 block truncate text-left text-sm text-slate-600 dark:text-slate-300', plain)}>{preview(exam)}</span> : null}
                </span>
                <ChevronDown className={cn('mt-1 size-4 shrink-0 text-slate-400 transition-transform', expanded && 'rotate-180')} aria-hidden />
              </button>
              {expanded ? (
                <div className="border-t border-slate-100 p-3 dark:border-slate-800">
                  <ExamBody exam={exam} />
                  {canChange(exam) ? (
                    <div className="mt-4 flex justify-end gap-2">
                      <Button variant="secondary" size="sm" onClick={() => setEditing(exam)}>
                        <Pencil className="me-1.5 size-4" aria-hidden />
                        {t('common.edit')}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setDeleting(exam)}>
                        <Trash2 className="me-1.5 size-4" aria-hidden />
                        {t('common.delete')}
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
      {list.length > shownCount ? (
        <div className="mt-3 flex justify-center">
          <Button variant="ghost" size="sm" onClick={() => setShownCount((count) => count + PAGE)}>{t('examinations.more', { count: list.length - shownCount })}</Button>
        </div>
      ) : null}

      <Modal open={editing !== null} wide title={editing === 'new' ? t('examinations.add') : t('examinations.edit')} onClose={() => setEditing(null)}>
        {editing ? <ExamForm patientId={patientId} exam={editing === 'new' ? null : editing} onDone={() => setEditing(null)} /> : null}
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title={t('examinations.deleteTitle')}
        message={t('examinations.deleteMessage', { date: deleting ? formatDate(deleting.date, i18n.language) : '' })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success(t('examinations.deleted'))
              setDeleting(null)
              setOpen(null)
            },
            onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
          })
        }}
      />
    </section>
  )
}
