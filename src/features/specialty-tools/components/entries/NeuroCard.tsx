import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Input } from '../../../../components/ui/Input.tsx'
import { Modal } from '../../../../components/ui/Modal.tsx'
import { Select } from '../../../../components/ui/Select.tsx'
import { useSaveToolEntry, useToolEntries } from '../../../../hooks/use-specialty-tools.ts'
import { getApiErrorMessage } from '../../../../lib/api.ts'
import {
  consciousnessLevels,
  eegResults,
  gaitFindings,
  headacheQualities,
  pupilFindings,
  seizureTypes,
  sensationFindings,
  strokeSides,
  type Eeg,
  type Headache,
  type NeuroExam,
  type Seizure,
  type StrokeScore,
  type ToolEntry,
} from '../../../../types/specialty-tools.types.ts'
import { formatDate, todayIso } from '../../../../utils/formatDate.ts'
import { Check, DateInput, EmptyNote, EntryActions, FormFooter, NumberFields, Stat, ToolSection } from './shared.tsx'
import { toNumber, toText } from './entry-utils.ts'
import { MetricTabs, TrendChart } from './TrendChart.tsx'

const KINDS = ['exam', 'seizure', 'headache', 'stroke', 'eeg'] as const
type NeuroKind = (typeof KINDS)[number]
type NeuroData = NeuroExam | Seizure | Headache | StrokeScore | Eeg
type NeuroEntry = ToolEntry<NeuroData>

const blank = (options: { value: string; label: string }[]) => [{ value: '', label: '—' }, ...options]

function saveEntry(save: ReturnType<typeof useSaveToolEntry>, t: (key: string) => string, entry: { id?: string; kind: NeuroKind; patientId: string; takenOn: string; data: Record<string, unknown> }, onDone: () => void) {
  save.mutate(
    { id: entry.id, tool: 'neuro', kind: entry.kind, patientId: entry.patientId, takenOn: entry.takenOn, data: entry.data },
    {
      onSuccess: () => {
        toast.success(t('tools.saved'))
        onDone()
      },
      onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
    },
  )
}

function ExamForm({ patientId, entry, onDone }: { patientId: string; entry?: ToolEntry<NeuroExam>; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const data = entry?.data
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [consciousness, setConsciousness] = useState(data?.consciousness ?? '')
  const [pupils, setPupils] = useState(data?.pupils ?? '')
  const [sensation, setSensation] = useState(data?.sensation ?? '')
  const [gait, setGait] = useState(data?.gait ?? '')
  const [cranial, setCranial] = useState(data?.cranial ?? '')
  const [notes, setNotes] = useState(data?.notes ?? '')
  const [values, setValues] = useState({ gcs: toText(data?.gcs), powerRight: toText(data?.powerRight), powerLeft: toText(data?.powerLeft) })
  const empty = !consciousness && !pupils && !sensation && !gait && !cranial.trim() && !notes.trim() && Object.values(values).every((value) => toNumber(value) == null)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    saveEntry(save, t, {
      id: entry?.id,
      kind: 'exam',
      patientId,
      takenOn,
      data: { consciousness, pupils, sensation, gait, cranial, notes, gcs: toNumber(values.gcs), powerRight: toNumber(values.powerRight), powerLeft: toNumber(values.powerLeft) },
    }, onDone)
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <DateInput label={t('tools.takenOn')} value={takenOn} max={todayIso()} onChange={setTakenOn} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label={t('tools.neuro.consciousness')} options={blank(consciousnessLevels.map((value) => ({ value, label: t(`tools.neuro.consciousnessOpt.${value}`) })))} value={consciousness} onChange={(event) => setConsciousness(event.target.value as NeuroExam['consciousness'])} />
        <Select label={t('tools.neuro.pupils')} options={blank(pupilFindings.map((value) => ({ value, label: t(`tools.neuro.pupilsOpt.${value}`) })))} value={pupils} onChange={(event) => setPupils(event.target.value as NeuroExam['pupils'])} />
        <Select label={t('tools.neuro.sensation')} options={blank(sensationFindings.map((value) => ({ value, label: t(`tools.neuro.sensationOpt.${value}`) })))} value={sensation} onChange={(event) => setSensation(event.target.value as NeuroExam['sensation'])} />
        <Select label={t('tools.neuro.gait')} options={blank(gaitFindings.map((value) => ({ value, label: t(`tools.neuro.gaitOpt.${value}`) })))} value={gait} onChange={(event) => setGait(event.target.value as NeuroExam['gait'])} />
      </div>
      <NumberFields
        specs={[
          { key: 'gcs', label: t('tools.neuro.gcs'), step: '1', min: 3, max: 15 },
          { key: 'powerRight', label: t('tools.neuro.powerRight'), step: '1', min: 0, max: 5 },
          { key: 'powerLeft', label: t('tools.neuro.powerLeft'), step: '1', min: 0, max: 5 },
        ]}
        values={values}
        onChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))}
      />
      <Input label={t('tools.neuro.cranial')} maxLength={500} value={cranial} onChange={(event) => setCranial(event.target.value)} />
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={save.isPending} disabled={empty} />
    </form>
  )
}

function SeizureForm({ patientId, entry, onDone }: { patientId: string; entry?: ToolEntry<Seizure>; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const data = entry?.data
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [type, setType] = useState<Seizure['type']>(data?.type ?? 'focal')
  const [duration, setDuration] = useState(toText(data?.durationMin))
  const [notes, setNotes] = useState(data?.notes ?? '')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    saveEntry(save, t, { id: entry?.id, kind: 'seizure', patientId, takenOn, data: { type, durationMin: toNumber(duration), notes } }, onDone)
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <div className="grid gap-3 sm:grid-cols-3">
        <DateInput label={t('tools.takenOn')} value={takenOn} max={todayIso()} onChange={setTakenOn} />
        <Select label={t('tools.neuro.type')} options={seizureTypes.map((value) => ({ value, label: t(`tools.neuro.seizureOpt.${value}`) }))} value={type} onChange={(event) => setType(event.target.value as Seizure['type'])} />
        <Input label={`${t('tools.neuro.durationMin')} (${t('tools.neuro.minutes')})`} type="number" step="1" min={0} max={240} value={duration} onChange={(event) => setDuration(event.target.value)} />
      </div>
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={save.isPending} />
    </form>
  )
}

function HeadacheForm({ patientId, entry, onDone }: { patientId: string; entry?: ToolEntry<Headache>; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const data = entry?.data
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [score, setScore] = useState(toText(data?.score))
  const [site, setSite] = useState(data?.site ?? '')
  const [quality, setQuality] = useState(data?.quality ?? '')
  const [aura, setAura] = useState(data?.aura ?? false)
  const [notes, setNotes] = useState(data?.notes ?? '')
  const empty = score === '' && !site.trim() && !notes.trim()

  const submit = (event: FormEvent) => {
    event.preventDefault()
    saveEntry(save, t, { id: entry?.id, kind: 'headache', patientId, takenOn, data: { score: toNumber(score), site, quality, aura, notes } }, onDone)
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <DateInput label={t('tools.takenOn')} value={takenOn} max={todayIso()} onChange={setTakenOn} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Input label={t('tools.neuro.score')} type="number" step="1" min={0} max={10} value={score} onChange={(event) => setScore(event.target.value)} />
        <Input label={t('tools.neuro.site')} maxLength={80} value={site} onChange={(event) => setSite(event.target.value)} />
        <Select label={t('tools.neuro.quality')} options={blank(headacheQualities.map((value) => ({ value, label: t(`tools.neuro.qualityOpt.${value}`) })))} value={quality} onChange={(event) => setQuality(event.target.value as Headache['quality'])} />
      </div>
      <Check label={t('tools.neuro.aura')} checked={aura} onChange={setAura} />
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={save.isPending} disabled={empty} />
    </form>
  )
}

function StrokeForm({ patientId, entry, onDone }: { patientId: string; entry?: ToolEntry<StrokeScore>; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const data = entry?.data
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [nihss, setNihss] = useState(toText(data?.nihss))
  const [side, setSide] = useState(data?.side ?? '')
  const [thrombolysis, setThrombolysis] = useState(data?.thrombolysis ?? false)
  const [notes, setNotes] = useState(data?.notes ?? '')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    saveEntry(save, t, { id: entry?.id, kind: 'stroke', patientId, takenOn, data: { nihss: toNumber(nihss), side, thrombolysis, notes } }, onDone)
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <div className="grid gap-3 sm:grid-cols-3">
        <DateInput label={t('tools.takenOn')} value={takenOn} max={todayIso()} onChange={setTakenOn} />
        <Input label={t('tools.neuro.nihss')} type="number" required step="1" min={0} max={42} value={nihss} onChange={(event) => setNihss(event.target.value)} />
        <Select label={t('tools.neuro.side')} options={blank(strokeSides.map((value) => ({ value, label: t(`tools.neuro.sideOpt.${value}`) })))} value={side} onChange={(event) => setSide(event.target.value as StrokeScore['side'])} />
      </div>
      <Check label={t('tools.neuro.thrombolysis')} checked={thrombolysis} onChange={setThrombolysis} />
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={save.isPending} disabled={nihss === ''} />
    </form>
  )
}

function EegForm({ patientId, entry, onDone }: { patientId: string; entry?: ToolEntry<Eeg>; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const data = entry?.data
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [result, setResult] = useState(data?.result ?? '')
  const [finding, setFinding] = useState(data?.finding ?? '')
  const [notes, setNotes] = useState(data?.notes ?? '')
  const empty = !result && !finding.trim() && !notes.trim()

  const submit = (event: FormEvent) => {
    event.preventDefault()
    saveEntry(save, t, { id: entry?.id, kind: 'eeg', patientId, takenOn, data: { result, finding, notes } }, onDone)
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <div className="grid gap-3 sm:grid-cols-2">
        <DateInput label={t('tools.takenOn')} value={takenOn} max={todayIso()} onChange={setTakenOn} />
        <Select label={t('tools.neuro.result')} options={blank(eegResults.map((value) => ({ value, label: t(`tools.neuro.eegOpt.${value}`) })))} value={result} onChange={(event) => setResult(event.target.value as Eeg['result'])} />
      </div>
      <Input label={t('tools.neuro.finding')} maxLength={500} value={finding} onChange={(event) => setFinding(event.target.value)} />
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={save.isPending} disabled={empty} />
    </form>
  )
}

function isHeadache(entry: NeuroEntry): entry is ToolEntry<Headache> {
  return entry.kind === 'headache'
}

function isExam(entry: NeuroEntry): entry is ToolEntry<NeuroExam> {
  return entry.kind === 'exam'
}

function isStroke(entry: NeuroEntry): entry is ToolEntry<StrokeScore> {
  return entry.kind === 'stroke'
}

export function NeuroCard({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation()
  const query = useToolEntries<NeuroData>('neuro', patientId)
  const [kind, setKind] = useState<NeuroKind>('exam')
  const [editing, setEditing] = useState<NeuroEntry | 'new' | null>(null)
  const entries = query.data ?? []
  const shown = entries.filter((entry) => entry.kind === kind)
  const lang = i18n.language
  const gcsPoints = entries.filter(isExam).filter((entry) => entry.data.gcs != null)
  const headachePoints = entries.filter(isHeadache).filter((entry) => entry.data.score != null)
  const strokePoints = entries.filter(isStroke)
  const lastGcs = gcsPoints.at(-1)?.data.gcs
  const lastScore = headachePoints.at(-1)?.data.score
  const lastNihss = strokePoints.at(-1)?.data.nihss
  const formKind: NeuroKind = editing && editing !== 'new' ? (editing.kind as NeuroKind) : kind

  return (
    <ToolSection title={t('tools.neuro.title')} hint={t('tools.neuro.hint')} addLabel={t(`tools.neuro.add.${kind}`)} onAdd={() => setEditing('new')}>
      {query.isError ? <p className="text-sm text-red-600">{t('common.errorMessage')}</p> : null}
      <MetricTabs options={KINDS.map((value) => ({ value, label: t(`tools.neuro.kind.${value}`) }))} value={kind} onChange={(value) => { setKind(value); setEditing(null) }} />
      {shown.length ? (
        <>
          {kind === 'exam' ? (
            <dl className="grid grid-cols-2 gap-3">
              <Stat label={t('tools.neuro.kind.exam')} value={shown.length} />
              <Stat label={t('tools.neuro.gcsNow')} value={lastGcs} tone={lastGcs != null && lastGcs <= 8 ? 'high' : undefined} />
            </dl>
          ) : null}
          {kind === 'headache' ? (
            <dl className="grid grid-cols-2 gap-3">
              <Stat label={t('tools.neuro.kind.headache')} value={shown.length} />
              <Stat label={t('tools.neuro.scoreNow')} value={lastScore != null ? `${lastScore}/10` : null} tone={lastScore != null && lastScore >= 7 ? 'high' : undefined} />
            </dl>
          ) : null}
          {kind === 'stroke' ? (
            <dl className="grid grid-cols-2 gap-3">
              <Stat label={t('tools.neuro.kind.stroke')} value={shown.length} />
              <Stat label={t('tools.neuro.nihssNow')} value={lastNihss} tone={lastNihss != null && lastNihss >= 5 ? 'high' : undefined} />
            </dl>
          ) : null}
          {kind === 'exam' && gcsPoints.length ? (
            <TrendChart points={gcsPoints.map((entry) => ({ id: entry.id, date: entry.takenOn, value: entry.data.gcs as number }))} unit="" label={t('tools.chartLabel', { metric: t('tools.neuro.gcs') })} empty={t('tools.noData')} />
          ) : null}
          {kind === 'headache' && headachePoints.length ? (
            <TrendChart points={headachePoints.map((entry) => ({ id: entry.id, date: entry.takenOn, value: entry.data.score as number }))} unit="/10" high={{ value: 7, from: true }} label={t('tools.chartLabel', { metric: t('tools.neuro.score') })} empty={t('tools.noData')} />
          ) : null}
          {kind === 'stroke' && strokePoints.length ? (
            <TrendChart points={strokePoints.map((entry) => ({ id: entry.id, date: entry.takenOn, value: entry.data.nihss }))} unit="" high={{ value: 5, from: true }} label={t('tools.chartLabel', { metric: t('tools.neuro.nihss') })} empty={t('tools.noData')} />
          ) : null}
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {[...shown].reverse().map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-3 py-2">
                <div>
                  <p className="font-medium">
                    {formatDate(entry.takenOn, lang)}
                    <span className="font-normal text-slate-600 dark:text-slate-300">{summary(entry, (key) => t(key))}</span>
                  </p>
                  <Detail entry={entry} />
                </div>
                <EntryActions id={entry.id} onEdit={() => setEditing(entry)} confirmText={t('tools.deleteConfirm')} />
              </li>
            ))}
          </ul>
        </>
      ) : query.isSuccess ? <EmptyNote>{t('tools.neuro.empty')}</EmptyNote> : null}
      <Modal wide open={editing !== null} title={t(`tools.neuro.${editing === 'new' ? 'add' : 'edit'}.${formKind}`)} onClose={() => setEditing(null)}>
        {editing && formKind === 'exam' ? <ExamForm patientId={patientId} entry={editing === 'new' ? undefined : editing as ToolEntry<NeuroExam>} onDone={() => setEditing(null)} /> : null}
        {editing && formKind === 'seizure' ? <SeizureForm patientId={patientId} entry={editing === 'new' ? undefined : editing as ToolEntry<Seizure>} onDone={() => setEditing(null)} /> : null}
        {editing && formKind === 'headache' ? <HeadacheForm patientId={patientId} entry={editing === 'new' ? undefined : editing as ToolEntry<Headache>} onDone={() => setEditing(null)} /> : null}
        {editing && formKind === 'stroke' ? <StrokeForm patientId={patientId} entry={editing === 'new' ? undefined : editing as ToolEntry<StrokeScore>} onDone={() => setEditing(null)} /> : null}
        {editing && formKind === 'eeg' ? <EegForm patientId={patientId} entry={editing === 'new' ? undefined : editing as ToolEntry<Eeg>} onDone={() => setEditing(null)} /> : null}
      </Modal>
    </ToolSection>
  )
}

function summary(entry: NeuroEntry, t: (key: string) => string) {
  const data = entry.data
  if (entry.kind === 'exam') {
    const exam = data as NeuroExam
    return [
      exam.consciousness ? t(`tools.neuro.consciousnessOpt.${exam.consciousness}`) : '',
      exam.gcs != null ? `GCS ${exam.gcs}` : '',
      exam.powerRight != null || exam.powerLeft != null ? `${exam.powerRight ?? '—'}/${exam.powerLeft ?? '—'}` : '',
      exam.gait ? t(`tools.neuro.gaitOpt.${exam.gait}`) : '',
    ].filter(Boolean).map((part) => ` · ${part}`).join('')
  }
  if (entry.kind === 'seizure') {
    const seizure = data as Seizure
    return ` · ${t(`tools.neuro.seizureOpt.${seizure.type}`)}${seizure.durationMin != null ? ` · ${seizure.durationMin} ${t('tools.neuro.minutes')}` : ''}`
  }
  if (entry.kind === 'headache') {
    const headache = data as Headache
    return [
      headache.score != null ? `${headache.score}/10` : '',
      headache.site,
      headache.quality ? t(`tools.neuro.qualityOpt.${headache.quality}`) : '',
      headache.aura ? t('tools.neuro.aura') : '',
    ].filter(Boolean).map((part) => ` · ${part}`).join('')
  }
  if (entry.kind === 'stroke') {
    const stroke = data as StrokeScore
    return ` · NIHSS ${stroke.nihss}${stroke.side ? ` · ${t(`tools.neuro.sideOpt.${stroke.side}`)}` : ''}${stroke.thrombolysis ? ` · ${t('tools.neuro.thrombolysis')}` : ''}`
  }
  const eeg = data as Eeg
  return eeg.result ? ` · ${t(`tools.neuro.eegOpt.${eeg.result}`)}` : ''
}

function Detail({ entry }: { entry: NeuroEntry }) {
  const data = entry.data
  const note = 'notes' in data ? data.notes : ''
  const extra = entry.kind === 'exam' ? (data as NeuroExam).cranial : entry.kind === 'eeg' ? (data as Eeg).finding : ''
  return (
    <>
      {extra ? <p className="text-slate-600 dark:text-slate-300">{extra}</p> : null}
      {note ? <p className="text-xs text-slate-500">{note}</p> : null}
    </>
  )
}
