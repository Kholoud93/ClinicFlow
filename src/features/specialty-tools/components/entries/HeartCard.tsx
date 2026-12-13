import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Input } from '../../../../components/ui/Input.tsx'
import { Modal } from '../../../../components/ui/Modal.tsx'
import { Select } from '../../../../components/ui/Select.tsx'
import { useSaveToolEntry, useToolEntries } from '../../../../hooks/use-specialty-tools.ts'
import { getApiErrorMessage } from '../../../../lib/api.ts'
import { effusions, heartRhythms, inrDrugs, stChanges, wallMotions, type Ecg, type Echo, type Inr, type ToolEntry } from '../../../../types/specialty-tools.types.ts'
import { Badge } from '../../../../components/ui/Badge.tsx'
import { useNow } from '../../../../hooks/use-now.ts'
import { formatDate, isoDate, todayIso } from '../../../../utils/formatDate.ts'
import { DateInput, EmptyNote, EntryActions, FormFooter, NumberFields, Stat, ToolSection } from './shared.tsx'
import { addDays, daysBetween, toNumber, toText } from './entry-utils.ts'
import { MetricTabs, TrendChart } from './TrendChart.tsx'

const KINDS = ['ecg', 'echo', 'inr'] as const
type HeartKind = (typeof KINDS)[number]
type HeartEntry = ToolEntry<Ecg | Echo | Inr>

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

const outOfRange = (data: Inr) => data.inr < data.targetLow || data.inr > data.targetHigh
/** Retest in a week when the INR is off target, otherwise in four weeks. */
const suggestNext = (takenOn: string, inr: number | null, low: number | null, high: number | null) =>
  inr == null || !takenOn ? '' : addDays(takenOn, low != null && high != null && (inr < low || inr > high) ? 7 : 28)

function InrForm({ patientId, entry, last, onDone }: { patientId: string; entry?: ToolEntry<Inr>; last?: ToolEntry<Inr>; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const data = entry?.data
  const base = data ?? last?.data
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [values, setValues] = useState({
    inr: toText(data?.inr), targetLow: toText(base?.targetLow ?? 2), targetHigh: toText(base?.targetHigh ?? 3), weeklyDoseMg: toText(base?.weeklyDoseMg),
  })
  const [drug, setDrug] = useState<Inr['drug']>(base?.drug ?? 'warfarin')
  const [nextOn, setNextOn] = useState(data?.nextOn ?? '')
  const [nextTouched, setNextTouched] = useState(Boolean(entry))
  const [notes, setNotes] = useState(data?.notes ?? '')
  const inr = toNumber(values.inr)
  const low = toNumber(values.targetLow)
  const high = toNumber(values.targetHigh)
  const off = inr != null && low != null && high != null && (inr < low || inr > high)

  const change = (key: string, value: string) => {
    const next = { ...values, [key]: value }
    setValues(next)
    if (!nextTouched) setNextOn(suggestNext(takenOn, toNumber(next.inr), toNumber(next.targetLow), toNumber(next.targetHigh)))
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const payload = { inr, targetLow: low ?? 2, targetHigh: high ?? 3, drug, weeklyDoseMg: toNumber(values.weeklyDoseMg), nextOn, notes }
    save.mutate(
      { id: entry?.id, tool: 'heart', kind: 'inr', patientId, takenOn, data: payload },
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
        <DateInput label={t('tools.takenOn')} value={takenOn} max={todayIso()} onChange={(value) => {
          setTakenOn(value)
          if (!nextTouched) setNextOn(suggestNext(value, inr, low, high))
        }} />
        <Select label={t('tools.heart.drug')} options={blank(inrDrugs.map((value) => ({ value, label: t(`tools.heart.drugOpt.${value}`) })))} value={drug} onChange={(event) => setDrug(event.target.value as Inr['drug'])} />
      </div>
      <NumberFields
        columns={4}
        specs={[
          { key: 'inr', label: t('tools.heart.inr'), step: '0.1', min: 0.5, max: 15 },
          { key: 'targetLow', label: t('tools.heart.targetLow'), step: '0.1', min: 1, max: 5 },
          { key: 'targetHigh', label: t('tools.heart.targetHigh'), step: '0.1', min: 1, max: 6 },
          { key: 'weeklyDoseMg', label: t('tools.heart.weeklyDoseMg'), unit: 'mg', step: '0.5', min: 0, max: 200 },
        ]}
        values={values}
        onChange={change}
      />
      {inr != null ? (
        <p className={off ? 'text-sm font-semibold text-rose-700 dark:text-rose-300' : 'text-sm text-emerald-700 dark:text-emerald-300'}>
          {off ? t(inr < (low ?? 0) ? 'tools.heart.inrLow' : 'tools.heart.inrHigh') : t('tools.heart.inrInRange')}
        </p>
      ) : null}
      <DateInput label={t('tools.heart.nextOn')} value={nextOn} required={false} onChange={(value) => { setNextOn(value); setNextTouched(true) }} />
      {!entry ? <p className="text-xs text-slate-500">{t('tools.heart.nextHint')}</p> : null}
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={save.isPending} disabled={inr == null || low == null || high == null || low >= high} />
    </form>
  )
}

function isEcg(entry: HeartEntry): entry is ToolEntry<Ecg> {
  return entry.kind === 'ecg'
}

export function HeartCard({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation()
  const query = useToolEntries<Ecg | Echo | Inr>('heart', patientId)
  const today = isoDate(useNow())
  const [kind, setKind] = useState<HeartKind>('ecg')
  const [editing, setEditing] = useState<HeartEntry | 'new' | null>(null)
  const entries = query.data ?? []
  const shown = entries.filter((entry) => entry.kind === kind)
  const lang = i18n.language
  const rates = entries.filter(isEcg).filter((entry) => entry.data.rate != null)
  const fractions = entries.filter((entry): entry is ToolEntry<Echo> => entry.kind === 'echo' && (entry.data as Echo).ef != null)
  const lastRate = rates.at(-1)?.data.rate
  const lastEf = fractions.at(-1)?.data.ef
  const inrs = entries.filter((entry): entry is ToolEntry<Inr> => entry.kind === 'inr')
  const lastInr = inrs.at(-1)
  const nextDays = lastInr?.data.nextOn ? daysBetween(today, lastInr.data.nextOn) : null
  const formKind = editing && editing !== 'new' ? editing.kind : kind

  return (
    <ToolSection title={t('tools.heart.title')} hint={t('tools.heart.hint')} addLabel={t(`tools.heart.add.${kind}`)} onAdd={() => setEditing('new')}>
      {query.isError ? <p className="text-sm text-red-600">{t('common.errorMessage')}</p> : null}
      <MetricTabs options={KINDS.map((value) => ({ value, label: t(`tools.heart.kind.${value}`) }))} value={kind} onChange={(value) => { setKind(value); setEditing(null) }} />
      {shown.length ? (
        <>
          <dl className="grid grid-cols-2 gap-3">
            {kind === 'inr' && lastInr ? (
              <>
                <Stat label={t('tools.heart.inrNow')} value={lastInr.data.inr} unit={t('tools.heart.target', { low: lastInr.data.targetLow, high: lastInr.data.targetHigh })} tone={outOfRange(lastInr.data) ? 'high' : undefined} />
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                  <dt className="text-xs text-slate-500">{t('tools.heart.nextOn')}</dt>
                  <dd className="mt-1 flex flex-wrap items-center gap-2 text-lg font-semibold">
                    {lastInr.data.nextOn ? formatDate(lastInr.data.nextOn, lang) : '—'}
                    {nextDays != null ? <Badge tone={nextDays < 0 ? 'danger' : nextDays <= 3 ? 'warning' : 'neutral'}>{nextDays < 0 ? t('tools.due.late', { count: -nextDays }) : nextDays === 0 ? t('tools.due.today') : t('tools.due.inDays', { count: nextDays })}</Badge> : null}
                  </dd>
                </div>
              </>
            ) : kind === 'ecg' ? (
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
          {kind === 'inr' && lastInr ? (
            <TrendChart
              points={inrs.map((entry) => ({ id: entry.id, date: entry.takenOn, value: entry.data.inr }))}
              unit="INR"
              label={t('tools.chartLabel', { metric: 'INR' })}
              band={{ low: lastInr.data.targetLow, high: lastInr.data.targetHigh }}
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
              if (entry.kind === 'inr') {
                const item = entry.data as Inr
                return (
                  <li key={entry.id} className="flex items-start justify-between gap-3 py-2">
                    <div>
                      <p className="font-medium">
                        {formatDate(entry.takenOn, lang)}
                        <span className={outOfRange(item) ? 'font-semibold text-rose-700 dark:text-rose-300' : 'font-normal text-slate-600 dark:text-slate-300'}> · INR {item.inr}</span>
                        <span className="font-normal text-slate-600 dark:text-slate-300">
                          {` · ${t('tools.heart.target', { low: item.targetLow, high: item.targetHigh })}`}
                          {item.drug ? ` · ${t(`tools.heart.drugOpt.${item.drug}`)}` : ''}
                          {item.weeklyDoseMg != null ? ` · ${t('tools.heart.weekly', { mg: item.weeklyDoseMg })}` : ''}
                        </span>
                      </p>
                      {item.notes ? <p className="text-xs text-slate-500">{item.notes}</p> : null}
                    </div>
                    <EntryActions id={entry.id} onEdit={() => setEditing(entry)} confirmText={t('tools.deleteConfirm')} />
                  </li>
                )
              }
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
        {editing && formKind === 'inr' ? <InrForm patientId={patientId} entry={editing === 'new' ? undefined : editing as ToolEntry<Inr>} last={lastInr} onDone={() => setEditing(null)} /> : null}
        {editing && formKind === 'echo' ? <EchoForm patientId={patientId} entry={editing === 'new' ? undefined : editing as ToolEntry<Echo>} onDone={() => setEditing(null)} /> : null}
      </Modal>
    </ToolSection>
  )
}
