import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Input } from '../../../../components/ui/Input.tsx'
import { Modal } from '../../../../components/ui/Modal.tsx'
import { useSaveToolEntry, useToolEntries } from '../../../../hooks/use-specialty-tools.ts'
import { getApiErrorMessage } from '../../../../lib/api.ts'
import type { ToolEntry, VitalsReading } from '../../../../types/specialty-tools.types.ts'
import { cn } from '../../../../utils/cn.ts'
import { formatDate, todayIso } from '../../../../utils/formatDate.ts'
import { DateInput, EmptyNote, EntryActions, FormFooter, NumberFields, Stat, ToolSection, type NumberSpec } from './shared.tsx'
import { toNumber, toText, isHigh, type Limit } from './entry-utils.ts'
import { MetricTabs, TrendChart } from './TrendChart.tsx'

type Metric = Exclude<keyof VitalsReading, 'notes'>

/** Each reading, its unit, input limits and where it counts as high. */
const METRICS: { key: Metric; unit: string; step: string; min: number; max: number; high?: Limit }[] = [
  { key: 'systolic', unit: 'mmHg', step: '1', min: 50, max: 260, high: { value: 140, from: true } },
  { key: 'diastolic', unit: 'mmHg', step: '1', min: 30, max: 160, high: { value: 90, from: true } },
  { key: 'pulse', unit: 'bpm', step: '1', min: 20, max: 250, high: { value: 100 } },
  { key: 'sugarFasting', unit: 'mg/dL', step: '1', min: 20, max: 700, high: { value: 126, from: true } },
  { key: 'sugarRandom', unit: 'mg/dL', step: '1', min: 20, max: 900, high: { value: 200, from: true } },
  { key: 'hba1c', unit: '%', step: '0.1', min: 3, max: 20, high: { value: 6.5, from: true } },
  { key: 'cholesterol', unit: 'mg/dL', step: '1', min: 50, max: 600, high: { value: 240, from: true } },
  { key: 'ldl', unit: 'mg/dL', step: '1', min: 10, max: 400, high: { value: 160, from: true } },
  { key: 'hdl', unit: 'mg/dL', step: '1', min: 5, max: 150 },
  { key: 'triglycerides', unit: 'mg/dL', step: '1', min: 20, max: 3000, high: { value: 200, from: true } },
  { key: 'weightKg', unit: 'kg', step: '0.1', min: 1, max: 350 },
  { key: 'heightCm', unit: 'cm', step: '0.1', min: 30, max: 250 },
  { key: 'waistCm', unit: 'cm', step: '0.1', min: 30, max: 250 },
  { key: 'creatinine', unit: 'mg/dL', step: '0.01', min: 0.1, max: 20, high: { value: 1.3 } },
  { key: 'urea', unit: 'mg/dL', step: '1', min: 1, max: 400, high: { value: 45 } },
  { key: 'uricAcid', unit: 'mg/dL', step: '0.1', min: 0.5, max: 20, high: { value: 7 } },
  { key: 'alt', unit: 'U/L', step: '1', min: 1, max: 5000, high: { value: 40 } },
  { key: 'ast', unit: 'U/L', step: '1', min: 1, max: 5000, high: { value: 40 } },
  { key: 'tsh', unit: 'mIU/L', step: '0.01', min: 0.001, max: 100, high: { value: 4.5 } },
  { key: 'hemoglobin', unit: 'g/dL', step: '0.1', min: 2, max: 25 },
]
const GROUPS: { key: string; metrics: Metric[] }[] = [
  { key: 'pressure', metrics: ['systolic', 'diastolic', 'pulse'] },
  { key: 'sugar', metrics: ['sugarFasting', 'sugarRandom', 'hba1c'] },
  { key: 'lipids', metrics: ['cholesterol', 'ldl', 'hdl', 'triglycerides'] },
  { key: 'body', metrics: ['weightKg', 'heightCm', 'waistCm'] },
  { key: 'kidney', metrics: ['creatinine', 'urea', 'uricAcid'] },
  { key: 'liver', metrics: ['alt', 'ast'] },
  { key: 'thyroidBlood', metrics: ['tsh', 'hemoglobin'] },
]
const metric = (key: Metric) => METRICS.find((item) => item.key === key)!

const bmi = (weightKg: number | null | undefined, heightCm: number | null | undefined) =>
  weightKg && heightCm ? Math.round((weightKg / (heightCm / 100) ** 2) * 10) / 10 : null

/** The last reading of a value, searching back through older visits. */
function latest(entries: ToolEntry<VitalsReading>[], key: Metric) {
  return entries.findLast((entry) => entry.data[key] != null)?.data[key] ?? null
}

function VitalsForm({ patientId, entry, onDone }: { patientId: string; entry?: ToolEntry<VitalsReading>; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(METRICS.map(({ key }) => [key, toText(entry?.data[key])])),
  )
  const [notes, setNotes] = useState(entry?.data.notes ?? '')
  const empty = METRICS.every(({ key }) => !values[key])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const data = { ...Object.fromEntries(METRICS.map(({ key }) => [key, toNumber(values[key])])), notes }
    save.mutate(
      { id: entry?.id, tool: 'vitals', kind: 'reading', patientId, takenOn, data },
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
      {GROUPS.map((group) => (
        <fieldset key={group.key} className="space-y-2">
          <legend className="text-sm font-semibold text-slate-700 dark:text-slate-200">{t(`tools.vitals.group.${group.key}`)}</legend>
          <NumberFields
            columns={group.metrics.length === 4 ? 4 : group.metrics.length === 2 ? 2 : 3}
            specs={group.metrics.map((key): NumberSpec => ({ ...metric(key), label: t(`tools.vitals.${key}`) }))}
            values={values}
            onChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))}
          />
        </fieldset>
      ))}
      <Input label={t('common.notes')} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={save.isPending} disabled={empty} />
    </form>
  )
}

/** Blood pressure, sugar, lipids and weight over time, for internal medicine, cardiology and nutrition. */
export function VitalsCard({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation()
  const query = useToolEntries<VitalsReading>('vitals', patientId)
  const [editing, setEditing] = useState<ToolEntry<VitalsReading> | 'new' | null>(null)
  const entries = query.data ?? []
  const charted = METRICS.filter(({ key }) => entries.some((entry) => entry.data[key] != null))
  const [chosen, setChosen] = useState<Metric>('systolic')
  const shown = charted.some(({ key }) => key === chosen) ? chosen : charted[0]?.key
  const weight = latest(entries, 'weightKg')
  const height = latest(entries, 'heightCm')
  const lastBmi = bmi(weight, height)
  const label = (key: Metric) => t(`tools.vitals.${key}`)

  return (
    <ToolSection title={t('tools.vitals.title')} hint={t('tools.vitals.hint')} addLabel={t('tools.vitals.add')} onAdd={() => setEditing('new')}>
      {query.isError ? <p className="text-sm text-red-600">{t('common.errorMessage')}</p> : null}
      {entries.length ? (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat
              label={t('tools.vitals.pressure')}
              value={latest(entries, 'systolic') != null ? `${latest(entries, 'systolic')}/${latest(entries, 'diastolic') ?? '—'}` : null}
              unit="mmHg"
              tone={isHigh(latest(entries, 'systolic'), metric('systolic').high) || isHigh(latest(entries, 'diastolic'), metric('diastolic').high) ? 'high' : undefined}
            />
            {(['sugarFasting', 'hba1c', 'ldl', 'weightKg'] as const).map((key) => (
              <Stat key={key} label={label(key)} value={latest(entries, key)} unit={metric(key).unit} tone={isHigh(latest(entries, key), metric(key).high) ? 'high' : undefined} />
            ))}
            <Stat label={t('tools.vitals.bmi')} value={lastBmi} unit="kg/m²" tone={lastBmi != null && lastBmi >= 30 ? 'high' : undefined} />
          </dl>
          {shown ? (
            <div className="space-y-3">
              <MetricTabs options={charted.map(({ key }) => ({ value: key, label: label(key) }))} value={shown} onChange={setChosen} />
              <TrendChart
                points={entries.filter((entry) => entry.data[shown] != null).map((entry) => ({ id: entry.id, date: entry.takenOn, value: entry.data[shown] as number }))}
                unit={metric(shown).unit}
                high={metric(shown).high}
                label={t('tools.chartLabel', { metric: label(shown) })}
                empty={t('tools.noData')}
              />
            </div>
          ) : null}
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {[...entries].reverse().map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                <div>
                  <p className="font-medium">{formatDate(entry.takenOn, i18n.language)}</p>
                  <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-1 text-slate-600 dark:text-slate-300">
                    {METRICS.filter(({ key }) => entry.data[key] != null).map(({ key, unit, high }) => (
                      <span key={key} className={cn(isHigh(entry.data[key], high) && 'font-semibold text-rose-700 dark:text-rose-300')}>
                        {label(key)} <bdi className="tabular-nums">{entry.data[key]}</bdi> <span className="text-xs text-slate-500">{unit}</span>
                      </span>
                    ))}
                  </p>
                  {entry.data.notes ? <p className="mt-1 text-xs text-slate-500">{entry.data.notes}</p> : null}
                </div>
                <EntryActions id={entry.id} onEdit={() => setEditing(entry)} confirmText={t('tools.deleteConfirm')} />
              </li>
            ))}
          </ul>
          <p className="text-xs text-slate-500">{t('tools.vitals.limitsNote')}</p>
        </>
      ) : query.isSuccess ? (
        <EmptyNote>{t('tools.vitals.empty')}</EmptyNote>
      ) : null}
      <Modal wide open={editing !== null} title={t(editing === 'new' ? 'tools.vitals.add' : 'tools.vitals.edit')} onClose={() => setEditing(null)}>
        {editing ? <VitalsForm patientId={patientId} entry={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} /> : null}
      </Modal>
    </ToolSection>
  )
}
