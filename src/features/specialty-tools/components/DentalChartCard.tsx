import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useDentalChart, useSetTooth } from '../../../hooks/use-specialty-tools.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { toothStatuses, type ToothEntry, type ToothStatus } from '../../../types/specialty-tools.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatTimestamp } from '../../../utils/formatDate.ts'

// The dentist's view: the patient's right on the left of the screen, upper jaw on top.
const permanent = {
  upper: [[18, 17, 16, 15, 14, 13, 12, 11], [21, 22, 23, 24, 25, 26, 27, 28]],
  lower: [[48, 47, 46, 45, 44, 43, 42, 41], [31, 32, 33, 34, 35, 36, 37, 38]],
}
const primary = {
  upper: [[55, 54, 53, 52, 51], [61, 62, 63, 64, 65]],
  lower: [[85, 84, 83, 82, 81], [71, 72, 73, 74, 75]],
}

const statusStyle: Record<ToothStatus, string> = {
  caries: 'border-red-500 bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200',
  filled: 'border-sky-500 bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200',
  crown: 'border-amber-500 bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  'root-canal': 'border-violet-500 bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200',
  implant: 'border-teal-600 bg-teal-100 text-teal-900 dark:bg-teal-950 dark:text-teal-200',
  bridge: 'border-orange-500 bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200',
  missing: 'border-dashed border-slate-400 bg-transparent text-slate-400 line-through',
  extract: 'border-rose-600 bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
}

function Tooth({ number, entry, onClick }: { number: number; entry?: ToothEntry; onClick: () => void }) {
  const { t } = useTranslation()
  const status = entry?.status || ''
  const label = [String(number), status ? t(`tools.dental.status.${status}`) : t('tools.dental.healthy'), entry?.note].filter(Boolean).join(' · ')
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={cn(
        'relative flex h-10 min-w-0 flex-1 items-center justify-center rounded-md border text-xs font-semibold tabular-nums transition hover:ring-2 hover:ring-teal-500/40',
        status ? statusStyle[status] : 'border-slate-300 bg-white text-slate-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200',
      )}
    >
      {number}
      {status === 'extract' ? <span aria-hidden className="absolute -top-1 end-0.5 text-[10px] font-bold">✕</span> : null}
      {entry?.note ? <span aria-hidden className="absolute bottom-0.5 size-1 rounded-full bg-current" /> : null}
    </button>
  )
}

function Arch({ rows, byTooth, onPick }: { rows: number[][]; byTooth: Map<number, ToothEntry>; onPick: (tooth: number) => void }) {
  return (
    <div className="flex gap-1.5">
      {rows.map((half, index) => (
        <div key={index} className={cn('flex flex-1 gap-1', index === 0 ? 'border-e-2 border-slate-300 pe-1.5 dark:border-slate-600' : '')}>
          {half.map((tooth) => <Tooth key={tooth} number={tooth} entry={byTooth.get(tooth)} onClick={() => onPick(tooth)} />)}
        </div>
      ))}
    </div>
  )
}

function ToothForm({ patientId, tooth, entry, onDone }: { patientId: string; tooth: number; entry?: ToothEntry; onDone: () => void }) {
  const { t, i18n } = useTranslation()
  const save = useSetTooth(patientId)
  const [status, setStatus] = useState<ToothStatus | ''>(entry?.status ?? '')
  const [note, setNote] = useState(entry?.note ?? '')
  const submit = (values: { status: ToothStatus | ''; note: string }) =>
    save.mutate({ tooth, ...values }, {
      onSuccess: () => {
        toast.success(t('tools.dental.saved'))
        onDone()
      },
      onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
    })

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        submit({ status, note })
      }}
    >
      <Select
        label={t('tools.dental.statusLabel')}
        value={status}
        options={[{ value: '', label: t('tools.dental.healthy') }, ...toothStatuses.map((value) => ({ value, label: t(`tools.dental.status.${value}`) }))]}
        onChange={(event) => setStatus(event.target.value as ToothStatus | '')}
      />
      <Textarea label={t('tools.dental.note')} rows={3} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
      {entry ? (
        <p className="text-xs text-slate-500">{t('tools.updatedBy', { name: entry.updatedByName || '—', date: formatTimestamp(entry.updatedAt, i18n.language) })}</p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        {entry ? (
          <Button type="button" variant="secondary" disabled={save.isPending} onClick={() => submit({ status: '', note: '' })}>
            {t('tools.dental.clear')}
          </Button>
        ) : null}
        <Button type="submit" disabled={save.isPending}>{t('common.save')}</Button>
      </div>
    </form>
  )
}

/** FDI tooth chart: tap a tooth to record what it needs or has had. */
export function DentalChartCard({ patientId }: { patientId: string }) {
  const { t } = useTranslation()
  const chart = useDentalChart(patientId)
  const entries = chart.data ?? []
  const byTooth = new Map(entries.map((entry) => [entry.tooth, entry]))
  const hasPrimary = entries.some((entry) => entry.tooth >= 51)
  const [showPrimary, setShowPrimary] = useState<boolean | null>(null)
  const primaryOn = showPrimary ?? hasPrimary
  const [picked, setPicked] = useState<number | null>(null)
  const used = toothStatuses.filter((status) => entries.some((entry) => entry.status === status))
  const set = primaryOn ? primary : permanent

  return (
    <section className={cn(cardClass, 'p-5')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{t('tools.dental.title')}</h2>
          <p className="mt-1 text-sm text-slate-500">{t('tools.dental.hint')}</p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-sm dark:border-slate-700" role="group">
          {[false, true].map((value) => (
            <button
              key={String(value)}
              type="button"
              aria-pressed={primaryOn === value}
              onClick={() => setShowPrimary(value)}
              className={cn('rounded-md px-3 py-1', primaryOn === value ? 'bg-teal-700 text-white' : 'text-slate-600 dark:text-slate-300')}
            >
              {t(value ? 'tools.dental.primary' : 'tools.dental.permanent')}
            </button>
          ))}
        </div>
      </div>

      {chart.isError ? <p className="mt-4 text-sm text-red-600">{t('common.errorMessage')}</p> : null}
      <div dir="ltr" className="mt-4 overflow-x-auto">
        <div className={cn('space-y-1', primaryOn ? 'min-w-[18rem]' : 'min-w-[30rem]')}>
          <div className="flex justify-between px-1 text-[11px] text-slate-400">
            <span>{t('tools.dental.right')}</span>
            <span>{t('tools.dental.upper')}</span>
            <span>{t('tools.dental.left')}</span>
          </div>
          <Arch rows={set.upper} byTooth={byTooth} onPick={setPicked} />
          <div className="my-1 border-t border-dashed border-slate-300 dark:border-slate-600" />
          <Arch rows={set.lower} byTooth={byTooth} onPick={setPicked} />
          <p className="text-center text-[11px] text-slate-400">{t('tools.dental.lower')}</p>
        </div>
      </div>

      {used.length ? (
        <ul className="mt-4 flex flex-wrap gap-2 text-xs">
          {used.map((status) => (
            <li key={status} className={cn('rounded-full border px-2 py-0.5', statusStyle[status])}>
              {t(`tools.dental.status.${status}`)} · {entries.filter((entry) => entry.status === status).map((entry) => entry.tooth).join('، ')}
            </li>
          ))}
        </ul>
      ) : chart.isSuccess ? (
        <p className="mt-4 text-sm text-slate-500">{t('tools.dental.empty')}</p>
      ) : null}

      {entries.some((entry) => entry.note) ? (
        <ul className="mt-4 space-y-1 text-sm">
          {entries.filter((entry) => entry.note).map((entry) => (
            <li key={entry.tooth}>
              <button type="button" className="text-start hover:underline" onClick={() => setPicked(entry.tooth)}>
                <span className="font-semibold tabular-nums">{entry.tooth}</span>
                <span className="text-slate-600 dark:text-slate-300"> — {entry.note}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <Modal open={picked !== null} title={t('tools.dental.toothTitle', { tooth: picked ?? '' })} onClose={() => setPicked(null)}>
        {picked !== null ? (
          <ToothForm key={picked} patientId={patientId} tooth={picked} entry={byTooth.get(picked)} onDone={() => setPicked(null)} />
        ) : null}
      </Modal>
    </section>
  )
}
