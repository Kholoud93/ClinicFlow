import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Input } from '../../../../components/ui/Input.tsx'
import { Modal } from '../../../../components/ui/Modal.tsx'
import { Textarea } from '../../../../components/ui/Textarea.tsx'
import { useSaveToolEntry, useToolEntries } from '../../../../hooks/use-specialty-tools.ts'
import { getApiErrorMessage } from '../../../../lib/api.ts'
import type { PhysioSession, ToolEntry } from '../../../../types/specialty-tools.types.ts'
import { cn } from '../../../../utils/cn.ts'
import { formatDate, todayIso } from '../../../../utils/formatDate.ts'
import { DateInput, EmptyNote, EntryActions, FormFooter, Stat, ToolSection } from './shared.tsx'
import { toNumber, toText } from './entry-utils.ts'
import { MetricTabs, TrendChart } from './TrendChart.tsx'

const painTone = (score: number) => (score >= 7 ? 'bg-rose-600 text-white' : score >= 4 ? 'bg-amber-400 text-slate-900' : 'bg-teal-600 text-white')

function SessionForm({ patientId, entry, last, onDone }: { patientId: string; entry?: ToolEntry<PhysioSession>; last?: PhysioSession; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [pain, setPain] = useState(toText(entry?.data.painScore))
  const [joint, setJoint] = useState(entry?.data.joint ?? last?.joint ?? '')
  const [movement, setMovement] = useState(entry?.data.movement ?? last?.movement ?? '')
  const [range, setRange] = useState(toText(entry?.data.rangeDeg))
  const [exercises, setExercises] = useState(entry?.data.exercises ?? last?.exercises ?? '')
  const [notes, setNotes] = useState(entry?.data.notes ?? '')
  const empty = !pain && !range && !exercises.trim() && !notes.trim()

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const data = { painScore: toNumber(pain), joint, movement, rangeDeg: toNumber(range), exercises, notes }
    save.mutate(
      { id: entry?.id, tool: 'physio', kind: 'session', patientId, takenOn, data },
      {
        onSuccess: () => {
          toast.success(t('tools.saved'))
          onDone()
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <DateInput label={t('tools.takenOn')} value={takenOn} max={todayIso()} onChange={setTakenOn} />
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-200">{t('tools.physio.painScore')}</legend>
        <div className="flex flex-wrap gap-1" dir="ltr">
          {Array.from({ length: 11 }, (_, score) => (
            <button
              key={score}
              type="button"
              aria-pressed={pain === String(score)}
              onClick={() => setPain(pain === String(score) ? '' : String(score))}
              className={cn('size-9 rounded-lg border text-sm font-semibold tabular-nums', pain === String(score) ? cn(painTone(score), 'border-transparent') : 'border-slate-200 dark:border-slate-700')}
            >
              {score}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-3">
        <Input label={t('tools.physio.joint')} placeholder={t('tools.physio.jointHint')} maxLength={80} value={joint} onChange={(event) => setJoint(event.target.value)} />
        <Input label={t('tools.physio.movement')} placeholder={t('tools.physio.movementHint')} maxLength={80} value={movement} onChange={(event) => setMovement(event.target.value)} />
        <Input label={`${t('tools.physio.rangeDeg')} (°)`} type="number" step="1" min={0} max={360} value={range} onChange={(event) => setRange(event.target.value)} />
      </div>
      <Textarea label={t('tools.physio.exercises')} rows={3} maxLength={1000} value={exercises} onChange={(event) => setExercises(event.target.value)} />
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={save.isPending} disabled={empty} />
    </form>
  )
}

/** Pain score and range of motion session by session, with the home exercises given. */
export function PhysioCard({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation()
  const query = useToolEntries<PhysioSession>('physio', patientId)
  const [editing, setEditing] = useState<ToolEntry<PhysioSession> | 'new' | null>(null)
  const [metric, setMetric] = useState<'painScore' | 'rangeDeg'>('painScore')
  const entries = query.data ?? []
  const lang = i18n.language
  const charted = (['painScore', 'rangeDeg'] as const).filter((key) => entries.some((entry) => entry.data[key] != null))
  const shown = charted.includes(metric) ? metric : charted[0]
  const firstPain = entries.find((entry) => entry.data.painScore != null)?.data.painScore
  const lastPain = entries.findLast((entry) => entry.data.painScore != null)?.data.painScore
  const lastRange = entries.findLast((entry) => entry.data.rangeDeg != null)?.data.rangeDeg

  return (
    <ToolSection title={t('tools.physio.title')} hint={t('tools.physio.hint')} addLabel={t('tools.physio.add')} onAdd={() => setEditing('new')}>
      {query.isError ? <p className="text-sm text-red-600">{t('common.errorMessage')}</p> : null}
      {entries.length ? (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label={t('tools.physio.sessions')} value={entries.length} />
            <Stat label={t('tools.physio.painNow')} value={lastPain != null ? `${lastPain}/10` : null} tone={lastPain != null && lastPain >= 7 ? 'high' : undefined} />
            <Stat label={t('tools.physio.painStart')} value={firstPain != null ? `${firstPain}/10` : null} />
            <Stat label={t('tools.physio.rangeNow')} value={lastRange != null ? `${lastRange}°` : null} />
          </dl>
          {shown ? (
            <div className="space-y-3">
              <MetricTabs options={charted.map((value) => ({ value, label: t(`tools.physio.${value}`) }))} value={shown} onChange={setMetric} />
              <TrendChart
                points={entries.filter((entry) => entry.data[shown] != null).map((entry) => ({ id: entry.id, date: entry.takenOn, value: entry.data[shown] as number }))}
                unit={shown === 'painScore' ? '/10' : '°'}
                label={t('tools.chartLabel', { metric: t(`tools.physio.${shown}`) })}
                empty={t('tools.noData')}
              />
            </div>
          ) : null}
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {[...entries].reverse().map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-3 py-2">
                <div className="flex gap-3">
                  {entry.data.painScore != null ? (
                    <span className={cn('inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-semibold tabular-nums', painTone(entry.data.painScore))} title={t('tools.physio.painScore')}>{entry.data.painScore}</span>
                  ) : <span className="size-8 shrink-0" />}
                  <div>
                    <p className="font-medium">
                      {formatDate(entry.takenOn, lang)}
                      {entry.data.joint || entry.data.movement ? <span className="font-normal text-slate-600 dark:text-slate-300"> · {[entry.data.joint, entry.data.movement].filter(Boolean).join(' – ')}</span> : null}
                      {entry.data.rangeDeg != null ? <span className="font-normal text-slate-600 dark:text-slate-300"> · {entry.data.rangeDeg}°</span> : null}
                    </p>
                    {entry.data.exercises ? <p className="mt-0.5 whitespace-pre-line text-slate-600 dark:text-slate-300">{entry.data.exercises}</p> : null}
                    {entry.data.notes ? <p className="text-xs text-slate-500">{entry.data.notes}</p> : null}
                  </div>
                </div>
                <EntryActions id={entry.id} onEdit={() => setEditing(entry)} confirmText={t('tools.deleteConfirm')} />
              </li>
            ))}
          </ul>
        </>
      ) : query.isSuccess ? <EmptyNote>{t('tools.physio.empty')}</EmptyNote> : null}
      <Modal wide open={editing !== null} title={t(editing === 'new' ? 'tools.physio.add' : 'tools.physio.edit')} onClose={() => setEditing(null)}>
        {editing ? <SessionForm patientId={patientId} entry={editing === 'new' ? undefined : editing} last={entries.at(-1)?.data} onDone={() => setEditing(null)} /> : null}
      </Modal>
    </ToolSection>
  )
}
