import { Check, Syringe } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { useGrowth, useRemoveToolEntry, useSaveToolEntry, useToolEntries } from '../../../hooks/use-specialty-tools.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { ToolEntry, VaccineDose } from '../../../types/specialty-tools.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, todayIso } from '../../../utils/formatDate.ts'
import { daysBetween } from './entries/entry-utils.ts'
import { DateInput, EmptyNote, FormFooter, ToolSection } from './entries/shared.tsx'
import { LATE_AFTER_DAYS, VACCINE_SCHEDULE, dueDate } from '../vaccine-schedule.ts'

type Status = 'given' | 'late' | 'due' | 'upcoming'

/** The card is hidden from patients older than this (6 years) who have no recorded doses. */
const HIDE_AFTER_MONTHS = 72

/** Records one dose: a scheduled vaccine (code fixed) or an extra one (name typed). */
function DoseForm({ patientId, vaccine, onDone }: { patientId: string; vaccine: string | null; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const [takenOn, setTakenOn] = useState(todayIso())
  const [name, setName] = useState('')
  const [batch, setBatch] = useState('')
  const [notes, setNotes] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const data: VaccineDose = { vaccine: vaccine ?? name.trim(), extra: vaccine == null, batch, notes }
    save.mutate(
      { tool: 'growth', kind: 'vaccine', patientId, takenOn, data },
      {
        onSuccess: () => {
          toast.success(t('tools.vaccines.saved'))
          onDone()
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      {vaccine ? (
        <p className="rounded-lg bg-teal-50 px-3 py-2 text-sm font-medium text-teal-800 dark:bg-teal-950 dark:text-teal-200">{t(`tools.vaccines.names.${vaccine}`)}</p>
      ) : (
        <Input label={t('tools.vaccines.extraName')} required maxLength={60} placeholder={t('tools.vaccines.extraPlaceholder')} value={name} onChange={(event) => setName(event.target.value)} />
      )}
      <DateInput label={t('tools.vaccines.givenOn')} value={takenOn} max={todayIso()} onChange={setTakenOn} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label={t('tools.vaccines.batch')} maxLength={40} value={batch} onChange={(event) => setBatch(event.target.value)} />
        <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </div>
      <FormFooter pending={save.isPending} disabled={!vaccine && !name.trim()} />
    </form>
  )
}

/** A given dose: when, the batch, and a way to undo a mistake. */
function DoseDetails({ entry, label, onDone }: { entry: ToolEntry<VaccineDose>; label: string; onDone: () => void }) {
  const { t, i18n } = useTranslation()
  const remove = useRemoveToolEntry()
  return (
    <div className="space-y-4 text-sm">
      <p className="rounded-lg bg-teal-50 px-3 py-2 font-medium text-teal-800 dark:bg-teal-950 dark:text-teal-200">{label}</p>
      <dl className="grid grid-cols-2 gap-3">
        <div><dt className="text-xs text-slate-500">{t('tools.vaccines.givenOn')}</dt><dd className="mt-1 font-medium">{formatDate(entry.takenOn, i18n.language)}</dd></div>
        <div><dt className="text-xs text-slate-500">{t('tools.vaccines.batch')}</dt><dd className="mt-1 font-medium">{entry.data.batch || '—'}</dd></div>
        <div className="col-span-2"><dt className="text-xs text-slate-500">{t('common.notes')}</dt><dd className="mt-1">{entry.data.notes || '—'}</dd></div>
        <div className="col-span-2"><dt className="text-xs text-slate-500">{t('tools.vaccines.recordedBy')}</dt><dd className="mt-1">{entry.recordedByName || '—'}</dd></div>
      </dl>
      <div className="flex justify-end">
        <Button
          variant="danger"
          disabled={remove.isPending}
          onClick={() => {
            if (!window.confirm(t('tools.vaccines.deleteConfirm'))) return
            remove.mutate(entry.id, {
              onSuccess: () => {
                toast.success(t('common.deleted'))
                onDone()
              },
              onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
            })
          }}
        >
          {t('tools.vaccines.undo')}
        </Button>
      </div>
    </div>
  )
}

const chipClass: Record<Status, string> = {
  given: 'border-teal-600 bg-teal-600 text-white',
  late: 'border-rose-400 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-200',
  due: 'border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-600 dark:bg-amber-950 dark:text-amber-100',
  upcoming: 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200',
}

/** Egypt's mandatory vaccination schedule for one child, with the doses given so far. */
export function VaccinesCard({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation()
  const growth = useGrowth(patientId)
  const doses = useToolEntries<VaccineDose>('growth', patientId)
  const [recording, setRecording] = useState<{ vaccine: string | null } | null>(null)
  const [viewing, setViewing] = useState<ToolEntry<VaccineDose> | null>(null)
  const dateOfBirth = growth.data?.dateOfBirth ?? ''
  const today = todayIso()
  const entries = (doses.data ?? []).filter((entry) => entry.kind === 'vaccine')
  const given = new Map(entries.filter((entry) => !entry.data.extra).map((entry) => [entry.data.vaccine, entry]))
  const extras = entries.filter((entry) => entry.data.extra)
  const known = /^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)

  const visits = VACCINE_SCHEDULE.map((visit) => {
    const due = known ? dueDate(dateOfBirth, visit.months) : null
    const items = visit.vaccines.map((code) => {
      const entry = given.get(code)
      let status: Status = 'upcoming'
      if (entry) status = 'given'
      else if (due && due <= today) status = daysBetween(due, today) > LATE_AFTER_DAYS ? 'late' : 'due'
      return { code, entry, status }
    })
    return { ...visit, due, items }
  })
  const next = visits.find((visit) => visit.items.some((item) => item.status !== 'given'))
  const dueNow = next?.items.some((item) => item.status === 'due') ?? false
  const lateCount = visits.flatMap((visit) => visit.items).filter((item) => item.status === 'late').length
  const ageLabel = (months: number) => (months === 0 ? t('tools.vaccines.atBirth') : t('tools.growth.ageMonths', { count: months }))
  // Older children and adults have no use for the schedule, unless doses were recorded for them.
  if (known && daysBetween(dueDate(dateOfBirth, HIDE_AFTER_MONTHS), today) > 0 && doses.isSuccess && !entries.length) return null
  const doseLabel = (entry: ToolEntry<VaccineDose>) => (entry.data.extra ? entry.data.vaccine : t(`tools.vaccines.names.${entry.data.vaccine}`))

  return (
    <ToolSection title={t('tools.vaccines.title')} hint={t('tools.vaccines.hint')} addLabel={t('tools.vaccines.addExtra')} onAdd={() => setRecording({ vaccine: null })}>
      {doses.isError ? <p className="text-sm text-red-600">{t('common.errorMessage')}</p> : null}
      {!known ? <EmptyNote>{t('tools.vaccines.noBirthDate')}</EmptyNote> : null}
      {known && next ? (
        <p className={cn('rounded-xl px-3 py-2 text-sm', lateCount ? 'bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-200' : dueNow ? 'bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100' : 'bg-slate-50 text-slate-700 dark:bg-slate-800 dark:text-slate-200')}>
          {lateCount
            ? t('tools.vaccines.lateSummary', { count: lateCount })
            : t(dueNow ? 'tools.vaccines.dueSummary' : 'tools.vaccines.nextSummary', { age: ageLabel(next.months), date: formatDate(next.due as string, i18n.language) })}
        </p>
      ) : known ? (
        <p className="rounded-xl bg-teal-50 px-3 py-2 text-sm text-teal-800 dark:bg-teal-950 dark:text-teal-200">{t('tools.vaccines.complete')}</p>
      ) : null}

      <ol className="divide-y divide-slate-100 dark:divide-slate-800">
        {visits.map((visit) => (
          <li key={visit.months} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
            <div className="w-32 shrink-0">
              <p className="text-sm font-semibold">{ageLabel(visit.months)}</p>
              {visit.due ? <p className="text-xs text-slate-500">{formatDate(visit.due, i18n.language)}</p> : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {visit.items.map(({ code, entry, status }) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => (entry ? setViewing(entry) : setRecording({ vaccine: code }))}
                  className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition hover:opacity-90', chipClass[status])}
                  aria-label={`${t(`tools.vaccines.names.${code}`)}: ${t(`tools.vaccines.status.${status}`)}`}
                >
                  {status === 'given' ? <Check className="size-3.5" aria-hidden /> : null}
                  {t(`tools.vaccines.names.${code}`)}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
        {(['given', 'due', 'late', 'upcoming'] as const).map((status) => (
          <span key={status} className="inline-flex items-center gap-1.5">
            <span className={cn('inline-block size-2.5 rounded-full border', chipClass[status])} aria-hidden />
            {t(`tools.vaccines.status.${status}`)}
          </span>
        ))}
      </div>

      {extras.length ? (
        <div>
          <h3 className="text-sm font-semibold">{t('tools.vaccines.extras')}</h3>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {extras.map((entry) => (
              <li key={entry.id}>
                <button type="button" onClick={() => setViewing(entry)} className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium', chipClass.given)}>
                  <Syringe className="size-3.5" aria-hidden />
                  {entry.data.vaccine} · {formatDate(entry.takenOn, i18n.language)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <Modal open={recording != null} title={recording?.vaccine ? t('tools.vaccines.record') : t('tools.vaccines.addExtra')} onClose={() => setRecording(null)}>
        {recording ? <DoseForm patientId={patientId} vaccine={recording.vaccine} onDone={() => setRecording(null)} /> : null}
      </Modal>
      <Modal open={viewing != null} title={t('tools.vaccines.given')} onClose={() => setViewing(null)}>
        {viewing ? <DoseDetails entry={viewing} label={doseLabel(viewing)} onDone={() => setViewing(null)} /> : null}
      </Modal>
    </ToolSection>
  )
}
