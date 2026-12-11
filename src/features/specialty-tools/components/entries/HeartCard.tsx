import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Input } from '../../../../components/ui/Input.tsx'
import { Modal } from '../../../../components/ui/Modal.tsx'
import { Select } from '../../../../components/ui/Select.tsx'
import { useSaveToolEntry, useToolEntries } from '../../../../hooks/use-specialty-tools.ts'
import { getApiErrorMessage } from '../../../../lib/api.ts'
import { effusions, heartRhythms, stChanges, wallMotions, type Ecg, type Echo, type ToolEntry } from '../../../../types/specialty-tools.types.ts'
import { formatDate, todayIso } from '../../../../utils/formatDate.ts'
import { DateInput, EmptyNote, EntryActions, FormFooter, NumberFields, Stat, ToolSection } from './shared.tsx'
import { toNumber, toText } from './entry-utils.ts'
import { MetricTabs, TrendChart } from './TrendChart.tsx'

const KINDS = ['ecg', 'echo'] as const
type HeartKind = (typeof KINDS)[number]
type HeartEntry = ToolEntry<Ecg | Echo>

const blank = (options: { value: string; label: string }[]) => [{ value: '', label: '—' }, ...options]

function EcgForm({ patientId, entry, onDone }: { patientId: string; entry?: ToolEntry<Ecg>; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const data = entry?.data
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [rhythm, setRhythm] = useState(data?.rhythm ?? '')
  const [st, setSt] = useState(data?.st ?? '')
  const [finding, setFinding] = useState(data?.finding ?? '')
  const [notes, setNotes] = useState(data?.notes ?? '')
  const [values, setValues] = useState({ rate: toText(data?.rate), prMs: toText(data?.prMs), qrsMs: toText(data?.qrsMs), qtcMs: toText(data?.qtcMs) })
  const empty = !rhythm && !st && !finding.trim() && Object.values(values).every((value) => toNumber(value) == null)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const payload = { rhythm, st, finding, notes, rate: toNumber(values.rate), prMs: toNumber(values.prMs), qrsMs: toNumber(values.qrsMs), qtcMs: toNumber(values.qtcMs) }
    save.mutate(
      { id: entry?.id, tool: 'heart', kind: 'ecg', patientId, takenOn, data: payload },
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
      <div className="grid gap-3 sm:grid-cols-2">
        <DateInput label={t('tools.takenOn')} value={takenOn} max={todayIso()} onChange={setTakenOn} />
        <Select label={t('tools.heart.rhythm')} options={blank(heartRhythms.map((value) => ({ value, label: t(`tools.heart.rhythmOpt.${value}`) })))} value={rhythm} onChange={(event) => setRhythm(event.target.value as Ecg['rhythm'])} />
        <Select label={t('tools.heart.st')} options={blank(stChanges.map((value) => ({ value, label: t(`tools.heart.stOpt.${value}`) })))} value={st} onChange={(event) => setSt(event.target.value as Ecg['st'])} />
      </div>
      <NumberFields
        columns={4}
        specs={[
          { key: 'rate', label: t('tools.heart.rate'), unit: 'bpm', step: '1', min: 20, max: 300 },
          { key: 'prMs', label: t('tools.heart.prMs'), unit: 'ms', step: '1', min: 40, max: 400 },
          { key: 'qrsMs', label: t('tools.heart.qrsMs'), unit: 'ms', step: '1', min: 40, max: 250 },
          { key: 'qtcMs', label: t('tools.heart.qtcMs'), unit: 'ms', step: '1', min: 250, max: 700 },
        ]}
        values={values}
        onChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))}
      />
      <Input label={t('tools.heart.finding')} maxLength={500} value={finding} onChange={(event) => setFinding(event.target.value)} />
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={save.isPending} disabled={empty} />
    </form>
  )
}

function EchoForm({ patientId, entry, onDone }: { patientId: string; entry?: ToolEntry<Echo>; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const data = entry?.data
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [wall, setWall] = useState(data?.wall ?? '')
  const [effusion, setEffusion] = useState(data?.effusion ?? '')
  const [valves, setValves] = useState(data?.valves ?? '')
  const [notes, setNotes] = useState(data?.notes ?? '')
  const [values, setValues] = useState({ ef: toText(data?.ef), lvidd: toText(data?.lvidd), la: toText(data?.la), pasp: toText(data?.pasp) })
  const empty = !wall && !effusion && !valves.trim() && !notes.trim() && Object.values(values).every((value) => toNumber(value) == null)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const payload = { wall, effusion, valves, notes, ef: toNumber(values.ef), lvidd: toNumber(values.lvidd), la: toNumber(values.la), pasp: toNumber(values.pasp) }
    save.mutate(
      { id: entry?.id, tool: 'heart', kind: 'echo', patientId, takenOn, data: payload },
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
      <NumberFields
        columns={4}
        specs={[
          { key: 'ef', label: t('tools.heart.ef'), unit: '%', step: '1', min: 5, max: 80 },
          { key: 'lvidd', label: t('tools.heart.lvidd'), unit: 'mm', step: '1', min: 20, max: 90 },
          { key: 'la', label: t('tools.heart.la'), unit: 'mm', step: '1', min: 15, max: 80 },
          { key: 'pasp', label: t('tools.heart.pasp'), unit: 'mmHg', step: '1', min: 10, max: 150 },
        ]}
        values={values}
        onChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label={t('tools.heart.wall')} options={blank(wallMotions.map((value) => ({ value, label: t(`tools.heart.wallOpt.${value}`) })))} value={wall} onChange={(event) => setWall(event.target.value as Echo['wall'])} />
        <Select label={t('tools.heart.effusion')} options={blank(effusions.map((value) => ({ value, label: t(`tools.heart.effusionOpt.${value}`) })))} value={effusion} onChange={(event) => setEffusion(event.target.value as Echo['effusion'])} />
      </div>
      <Input label={t('tools.heart.valves')} maxLength={500} value={valves} onChange={(event) => setValves(event.target.value)} />
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={save.isPending} disabled={empty} />
    </form>
  )
}

function isEcg(entry: HeartEntry): entry is ToolEntry<Ecg> {
  return entry.kind === 'ecg'
}

export function HeartCard({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation()
  const query = useToolEntries<Ecg | Echo>('heart', patientId)
  const [kind, setKind] = useState<HeartKind>('ecg')
  const [editing, setEditing] = useState<HeartEntry | 'new' | null>(null)
  const entries = query.data ?? []
  const shown = entries.filter((entry) => entry.kind === kind)
  const lang = i18n.language
  const rates = entries.filter(isEcg).filter((entry) => entry.data.rate != null)
  const fractions = entries.filter((entry): entry is ToolEntry<Echo> => entry.kind === 'echo' && (entry.data as Echo).ef != null)
  const lastRate = rates.at(-1)?.data.rate
  const lastEf = fractions.at(-1)?.data.ef
  const formKind = editing && editing !== 'new' ? editing.kind : kind

  return (
    <ToolSection title={t('tools.heart.title')} hint={t('tools.heart.hint')} addLabel={t(`tools.heart.add.${kind}`)} onAdd={() => setEditing('new')}>
      {query.isError ? <p className="text-sm text-red-600">{t('common.errorMessage')}</p> : null}
      <MetricTabs options={KINDS.map((value) => ({ value, label: t(`tools.heart.kind.${value}`) }))} value={kind} onChange={(value) => { setKind(value); setEditing(null) }} />
      {shown.length ? (
        <>
          <dl className="grid grid-cols-2 gap-3">
            {kind === 'ecg' ? (
              <>
                <Stat label={t('tools.heart.kind.ecg')} value={shown.length} />
                <Stat label={t('tools.heart.rateNow')} value={lastRate} unit="bpm" tone={lastRate != null && lastRate > 100 ? 'high' : undefined} />
              </>
            ) : (
              <>
                <Stat label={t('tools.heart.kind.echo')} value={shown.length} />
                <Stat label={t('tools.heart.efNow')} value={lastEf} unit="%" tone={lastEf != null && lastEf < 50 ? 'high' : undefined} />
              </>
            )}
          </dl>
          {kind === 'ecg' && rates.length ? (
            <TrendChart
              points={rates.map((entry) => ({ id: entry.id, date: entry.takenOn, value: entry.data.rate as number }))}
              unit="bpm"
              label={t('tools.chartLabel', { metric: t('tools.heart.rate') })}
              high={{ value: 100 }}
              empty={t('tools.noData')}
            />
          ) : null}
          {kind === 'echo' && fractions.length ? (
            <TrendChart
              points={fractions.map((entry) => ({ id: entry.id, date: entry.takenOn, value: entry.data.ef as number }))}
              unit="%"
              label={t('tools.chartLabel', { metric: t('tools.heart.ef') })}
              empty={t('tools.noData')}
            />
          ) : null}
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {[...shown].reverse().map((entry) => {
              const echo = isEcg(entry) ? null : entry.data as Echo
              return (
                <li key={entry.id} className="flex items-start justify-between gap-3 py-2">
                  <div>
                    <p className="font-medium">
                      {formatDate(entry.takenOn, lang)}
                      {isEcg(entry) ? (
                        <span className="font-normal text-slate-600 dark:text-slate-300">
                          {entry.data.rhythm ? ` · ${t(`tools.heart.rhythmOpt.${entry.data.rhythm}`)}` : ''}
                          {entry.data.rate != null ? ` · ${entry.data.rate} bpm` : ''}
                          {entry.data.qtcMs != null ? ` · QTc ${entry.data.qtcMs}` : ''}
                          {entry.data.st ? ` · ST ${t(`tools.heart.stOpt.${entry.data.st}`)}` : ''}
                        </span>
                      ) : (
                        <span className="font-normal text-slate-600 dark:text-slate-300">
                          {echo?.ef != null ? ` · EF ${echo.ef}%` : ''}
                          {echo?.pasp != null ? ` · PASP ${echo.pasp}` : ''}
                          {echo?.wall ? ` · ${t(`tools.heart.wallOpt.${echo.wall}`)}` : ''}
                          {echo?.effusion ? ` · ${t(`tools.heart.effusionOpt.${echo.effusion}`)}` : ''}
                        </span>
                      )}
                    </p>
                    {isEcg(entry) && entry.data.finding ? <p className="text-slate-600 dark:text-slate-300">{entry.data.finding}</p> : null}
                    {echo?.valves ? <p className="text-slate-600 dark:text-slate-300">{echo.valves}</p> : null}
                    {entry.data.notes ? <p className="text-xs text-slate-500">{entry.data.notes}</p> : null}
                  </div>
                  <EntryActions id={entry.id} onEdit={() => setEditing(entry)} confirmText={t('tools.deleteConfirm')} />
                </li>
              )
            })}
          </ul>
        </>
      ) : query.isSuccess ? <EmptyNote>{t('tools.heart.empty')}</EmptyNote> : null}
      <Modal wide open={editing !== null} title={t(`tools.heart.${editing === 'new' ? 'add' : 'edit'}.${formKind}`)} onClose={() => setEditing(null)}>
        {editing && formKind === 'ecg' ? <EcgForm patientId={patientId} entry={editing === 'new' ? undefined : editing as ToolEntry<Ecg>} onDone={() => setEditing(null)} /> : null}
        {editing && formKind === 'echo' ? <EchoForm patientId={patientId} entry={editing === 'new' ? undefined : editing as ToolEntry<Echo>} onDone={() => setEditing(null)} /> : null}
      </Modal>
    </ToolSection>
  )
}
