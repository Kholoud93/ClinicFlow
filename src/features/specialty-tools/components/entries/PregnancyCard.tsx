import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge } from '../../../../components/ui/Badge.tsx'
import { Button } from '../../../../components/ui/Button.tsx'
import { Input } from '../../../../components/ui/Input.tsx'
import { Modal } from '../../../../components/ui/Modal.tsx'
import { Select } from '../../../../components/ui/Select.tsx'
import { Textarea } from '../../../../components/ui/Textarea.tsx'
import { useNow } from '../../../../hooks/use-now.ts'
import { useSaveToolEntry, useToolEntries } from '../../../../hooks/use-specialty-tools.ts'
import { getApiErrorMessage } from '../../../../lib/api.ts'
import type { Pregnancy, PregnancyVisit, ToolEntry } from '../../../../types/specialty-tools.types.ts'
import { cn } from '../../../../utils/cn.ts'
import { formatDate, isoDate, todayIso } from '../../../../utils/formatDate.ts'
import { Check, DateInput, EmptyNote, EntryActions, FormFooter, NumberFields, ToolSection } from './shared.tsx'
import { addDays, daysBetween, toNumber, toText } from './entry-utils.ts'
import { FetalGrowthChart, type FetalPoint } from './FetalGrowthChart.tsx'
import { fetalPercentile, fetalSize, formatFetalPercentile, hadlockEfw } from '../../fetal-growth.ts'

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

/** The usual checks of a pregnancy and the weeks they are done in. */
const MILESTONES: { key: string; from: number; to: number; rhNegativeOnly?: boolean }[] = [
  { key: 'dating', from: 6, to: 10 },
  { key: 'firstLabs', from: 8, to: 13 },
  { key: 'nt', from: 11, to: 14 },
  { key: 'anomaly', from: 18, to: 22 },
  { key: 'glucose', from: 24, to: 28 },
  { key: 'antiD', from: 28, to: 29, rhNegativeOnly: true },
  { key: 'tetanus', from: 27, to: 36 },
  { key: 'growth', from: 32, to: 34 },
  { key: 'gbs', from: 36, to: 37 },
]

/** Gestational age from the last period: weeks and days, plus the due date (Naegele: LMP + 280 days). */
function gestation(lmp: string, today: string) {
  const days = Math.max(daysBetween(lmp, today), 0)
  return { weeks: Math.floor(days / 7), days: days % 7, edd: addDays(lmp, 280) }
}

type Options = { value: string; label: string }[]

function PregnancyForm({ patientId, entry, onDone }: { patientId: string; entry?: ToolEntry<Pregnancy>; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const data = entry?.data
  const [lmp, setLmp] = useState(data?.lmp ?? '')
  const [values, setValues] = useState<Record<string, string>>({
    gravida: toText(data?.gravida), para: toText(data?.para), abortions: toText(data?.abortions), cesareans: toText(data?.cesareans),
  })
  const [bloodGroup, setBloodGroup] = useState(data?.bloodGroup ?? '')
  const [status, setStatus] = useState<Pregnancy['status']>(data?.status ?? 'ongoing')
  const [outcomeOn, setOutcomeOn] = useState(data?.outcomeOn ?? '')
  const [outcomeNote, setOutcomeNote] = useState(data?.outcomeNote ?? '')
  const [notes, setNotes] = useState(data?.notes ?? '')
  const bloodOptions: Options = [{ value: '', label: t('tools.pregnancy.unknown') }, ...BLOOD_GROUPS.map((group) => ({ value: group, label: group }))]
  const statusOptions: Options = (['ongoing', 'delivered', 'ended'] as const).map((value) => ({ value, label: t(`tools.pregnancy.status.${value}`) }))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const payload: Pregnancy = {
      lmp,
      gravida: toNumber(values.gravida), para: toNumber(values.para), abortions: toNumber(values.abortions), cesareans: toNumber(values.cesareans),
      bloodGroup, status, outcomeOn: status === 'ongoing' ? '' : outcomeOn, outcomeNote: status === 'ongoing' ? '' : outcomeNote,
      doneMilestones: data?.doneMilestones ?? [], notes,
    }
    save.mutate(
      { id: entry?.id, tool: 'pregnancy', kind: 'pregnancy', patientId, takenOn: lmp, data: payload },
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
      <DateInput label={t('tools.pregnancy.lmp')} value={lmp} max={todayIso()} onChange={setLmp} />
      <NumberFields
        columns={4}
        specs={(['gravida', 'para', 'abortions', 'cesareans'] as const).map((key) => ({ key, label: t(`tools.pregnancy.${key}`), step: '1', min: key === 'gravida' ? 1 : 0, max: 30 }))}
        values={values}
        onChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label={t('tools.pregnancy.bloodGroup')} options={bloodOptions} value={bloodGroup} onChange={(event) => setBloodGroup(event.target.value)} />
        {entry ? <Select label={t('tools.pregnancy.statusLabel')} options={statusOptions} value={status} onChange={(event) => setStatus(event.target.value as Pregnancy['status'])} /> : null}
      </div>
      {status !== 'ongoing' ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <DateInput label={t('tools.pregnancy.outcomeOn')} value={outcomeOn} max={todayIso()} required={false} onChange={setOutcomeOn} />
          <Input label={t('tools.pregnancy.outcomeNote')} maxLength={500} value={outcomeNote} onChange={(event) => setOutcomeNote(event.target.value)} />
        </div>
      ) : null}
      <Input label={t('common.notes')} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={save.isPending} disabled={!lmp} />
    </form>
  )
}

const VISIT_NUMBERS = [
  { key: 'weightKg', unit: 'kg', step: '0.1', min: 30, max: 250 },
  { key: 'systolic', unit: 'mmHg', step: '1', min: 50, max: 260 },
  { key: 'diastolic', unit: 'mmHg', step: '1', min: 30, max: 160 },
  { key: 'fetalHeartRate', unit: 'bpm', step: '1', min: 60, max: 220 },
  { key: 'fundalHeightCm', unit: 'cm', step: '0.5', min: 5, max: 50 },
  { key: 'efwGrams', unit: 'g', step: '1', min: 50, max: 6000 },
] as const

/** Ultrasound biometry: millimetres, and the amniotic fluid index in centimetres. */
const BIOMETRY = [
  { key: 'bpdMm', unit: 'mm', step: '0.1', min: 10, max: 120 },
  { key: 'hcMm', unit: 'mm', step: '0.1', min: 50, max: 400 },
  { key: 'acMm', unit: 'mm', step: '0.1', min: 40, max: 450 },
  { key: 'flMm', unit: 'mm', step: '0.1', min: 5, max: 90 },
  { key: 'afiCm', unit: 'cm', step: '0.1', min: 0, max: 40 },
] as const

const VISIT_KEYS = [...VISIT_NUMBERS, ...BIOMETRY]

/** The visit's fetal weight: as entered, or worked out from HC, AC and FL. */
function visitEfw(data: PregnancyVisit) {
  return data.efwGrams ?? hadlockEfw(data.hcMm, data.acMm, data.flMm)
}

function VisitForm({ pregnancy, entry, onDone }: { pregnancy: ToolEntry<Pregnancy>; entry?: ToolEntry<PregnancyVisit>; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(VISIT_KEYS.map(({ key }) => [key, toText(entry?.data[key])])))
  const [presentation, setPresentation] = useState<PregnancyVisit['presentation']>(entry?.data.presentation ?? '')
  const [ultrasound, setUltrasound] = useState(entry?.data.ultrasound ?? '')
  const [notes, setNotes] = useState(entry?.data.notes ?? '')
  const computedEfw = hadlockEfw(toNumber(values.hcMm), toNumber(values.acMm), toNumber(values.flMm))
  const presentationOptions: Options = (['', 'cephalic', 'breech', 'transverse'] as const).map((value) => ({ value, label: t(`tools.pregnancy.presentation.${value || 'none'}`) }))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const data = { ...Object.fromEntries(VISIT_KEYS.map(({ key }) => [key, toNumber(values[key])])), presentation, ultrasound, notes }
    save.mutate(
      { id: entry?.id, tool: 'pregnancy', kind: 'visit', parentId: pregnancy.id, patientId: pregnancy.patientId, takenOn, data },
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
        specs={VISIT_NUMBERS.map((spec) => ({ ...spec, label: t(`tools.pregnancy.visit.${spec.key}`) }))}
        values={values}
        onChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))}
      />
      <fieldset className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
        <legend className="px-1 text-sm font-semibold">{t('tools.pregnancy.biometry')}</legend>
        <NumberFields
          columns={4}
          specs={BIOMETRY.map((spec) => ({ ...spec, label: t(`tools.pregnancy.visit.${spec.key}`) }))}
          values={values}
          onChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))}
        />
        {computedEfw != null ? (
          <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <span>{t('tools.pregnancy.computedEfw', { grams: computedEfw })}</span>
            {toNumber(values.efwGrams) !== computedEfw ? (
              <Button type="button" variant="secondary" size="sm" onClick={() => setValues((current) => ({ ...current, efwGrams: String(computedEfw) }))}>
                {t('tools.pregnancy.useEfw')}
              </Button>
            ) : null}
          </p>
        ) : null}
      </fieldset>
      <Select label={t('tools.pregnancy.presentationLabel')} options={presentationOptions} value={presentation} onChange={(event) => setPresentation(event.target.value as PregnancyVisit['presentation'])} />
      <Textarea label={t('tools.pregnancy.visit.ultrasound')} rows={3} maxLength={1000} value={ultrasound} onChange={(event) => setUltrasound(event.target.value)} />
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={save.isPending} />
    </form>
  )
}

function PregnancyPanel({ pregnancy, visits, onEdit }: { pregnancy: ToolEntry<Pregnancy>; visits: ToolEntry<PregnancyVisit>[]; onEdit: () => void }) {
  const { t, i18n } = useTranslation()
  const save = useSaveToolEntry()
  const today = isoDate(useNow())
  const [visit, setVisit] = useState<ToolEntry<PregnancyVisit> | 'new' | null>(null)
  const { data } = pregnancy
  const ongoing = data.status === 'ongoing'
  const age = gestation(data.lmp, data.status === 'ongoing' || !data.outcomeOn ? today : data.outcomeOn)
  const fetalPoints: FetalPoint[] = visits.flatMap((item) => {
    const grams = visitEfw(item.data)
    if (grams == null) return []
    const week = gestation(data.lmp, item.takenOn)
    return [{ id: item.id, weeks: week.weeks + week.days / 7, grams, label: t('tools.pregnancy.weekShort', { week: `${week.weeks}+${week.days}` }) }]
  })
  const rhNegative = data.bloodGroup.endsWith('-')
  const milestones = MILESTONES.filter((item) => !item.rhNegativeOnly || rhNegative)
  const history = (['gravida', 'para', 'abortions', 'cesareans'] as const)
    .filter((key) => data[key] != null)
    .map((key) => `${t(`tools.pregnancy.short.${key}`)}${data[key]}`)
    .join(' ')
  const lang = i18n.language

  const toggle = (key: string, done: boolean) => {
    const doneMilestones = done ? [...data.doneMilestones, key] : data.doneMilestones.filter((item) => item !== key)
    save.mutate(
      { id: pregnancy.id, tool: 'pregnancy', kind: 'pregnancy', patientId: pregnancy.patientId, takenOn: pregnancy.takenOn, data: { ...data, doneMilestones } },
      { onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))) },
    )
  }

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="flex flex-wrap items-center gap-2">
            {ongoing ? (
              <span className="text-2xl font-semibold tabular-nums">{t('tools.pregnancy.ga', { weeks: age.weeks, days: age.days })}</span>
            ) : (
              <Badge tone={data.status === 'delivered' ? 'success' : 'neutral'}>{t(`tools.pregnancy.status.${data.status}`)}</Badge>
            )}
            {data.bloodGroup ? <Badge tone={rhNegative ? 'warning' : 'neutral'}>{data.bloodGroup}</Badge> : null}
            {history ? <bdi dir="ltr" className="text-sm text-slate-600 dark:text-slate-300">{history}</bdi> : null}
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {t('tools.pregnancy.lmp')}: {formatDate(data.lmp, lang)} · {t('tools.pregnancy.edd')}: <strong>{formatDate(age.edd, lang)}</strong>
          </p>
          {!ongoing && (data.outcomeOn || data.outcomeNote) ? (
            <p className="text-sm text-slate-600 dark:text-slate-300">{[data.outcomeOn && formatDate(data.outcomeOn, lang), data.outcomeNote].filter(Boolean).join(' · ')}</p>
          ) : null}
          {data.notes ? <p className="text-sm text-slate-500">{data.notes}</p> : null}
        </div>
        <span className="inline-flex items-center gap-1">
          {ongoing ? <Button variant="secondary" onClick={() => setVisit('new')}>{t('tools.pregnancy.addVisit')}</Button> : null}
          <EntryActions id={pregnancy.id} onEdit={onEdit} confirmText={t('tools.pregnancy.deleteConfirm')} />
        </span>
      </div>

      {ongoing ? (
        <div>
          <h3 className="mb-2 text-sm font-semibold">{t('tools.pregnancy.milestones')}</h3>
          <ul className="grid gap-2 sm:grid-cols-2">
            {milestones.map((item) => {
              const done = data.doneMilestones.includes(item.key)
              const state = done ? 'done' : age.weeks > item.to ? 'late' : age.weeks >= item.from ? 'now' : 'later'
              return (
                <li key={item.key} className="flex items-center justify-between gap-2">
                  <Check label={t(`tools.pregnancy.milestone.${item.key}`)} checked={done} disabled={save.isPending} onChange={(value) => toggle(item.key, value)} />
                  <span className={cn('text-xs whitespace-nowrap', state === 'late' ? 'font-semibold text-rose-700 dark:text-rose-300' : state === 'now' ? 'font-semibold text-amber-700 dark:text-amber-300' : 'text-slate-500')}>
                    {state === 'done' ? '' : t(`tools.pregnancy.when.${state}`, { from: item.from, to: item.to })}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}

      {fetalPoints.length ? (
        <div>
          <h3 className="mb-2 text-sm font-semibold">{t('tools.pregnancy.fetalGrowth')}</h3>
          <FetalGrowthChart points={fetalPoints} />
        </div>
      ) : null}

      {visits.length ? (
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm [&_td]:px-1.5 [&_th]:px-1.5">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="py-2 text-start font-medium">{t('tools.takenOn')}</th>
                <th className="py-2 text-start font-medium">{t('tools.pregnancy.week')}</th>
                <th className="py-2 text-start font-medium">{t('tools.pregnancy.visit.weightKg')}</th>
                <th className="py-2 text-start font-medium">{t('tools.pregnancy.bp')}</th>
                <th className="py-2 text-start font-medium">{t('tools.pregnancy.visit.fetalHeartRate')}</th>
                <th className="py-2 text-start font-medium">{t('tools.pregnancy.visit.fundalHeightCm')}</th>
                <th className="py-2 text-start font-medium">{t('tools.pregnancy.efwShort')}</th>
                <th className="py-2 text-start font-medium">{t('tools.pregnancy.visit.ultrasound')}</th>
                <th><span className="sr-only">{t('common.actions')}</span></th>
              </tr>
            </thead>
            <tbody>
              {[...visits].reverse().map((item) => {
                const week = gestation(data.lmp, item.takenOn)
                const highBp = (item.data.systolic ?? 0) >= 140 || (item.data.diastolic ?? 0) >= 90
                const efw = visitEfw(item.data)
                const percentile = efw != null ? fetalPercentile(week.weeks + week.days / 7, efw) : null
                const size = fetalSize(percentile)
                const biometry = BIOMETRY.filter(({ key }) => item.data[key] != null).map(({ key, unit }) => `${t(`tools.pregnancy.short.${key}`)} ${item.data[key]} ${unit}`)
                return (
                  <tr key={item.id} className="border-t border-slate-100 align-top dark:border-slate-800">
                    <td className="py-2 whitespace-nowrap">{formatDate(item.takenOn, lang)}</td>
                    <td className="py-2 tabular-nums"><bdi dir="ltr">{week.weeks}+{week.days}</bdi></td>
                    <td className="py-2 tabular-nums">{item.data.weightKg ?? '—'}</td>
                    <td className={cn('py-2 tabular-nums', highBp && 'font-semibold text-rose-700 dark:text-rose-300')}>
                      {item.data.systolic != null ? <bdi dir="ltr">{item.data.systolic}/{item.data.diastolic ?? '—'}</bdi> : '—'}
                    </td>
                    <td className="py-2 tabular-nums">{item.data.fetalHeartRate ?? '—'}</td>
                    <td className="py-2 tabular-nums">{item.data.fundalHeightCm ?? '—'}</td>
                    <td className="py-2 tabular-nums whitespace-nowrap">
                      {efw != null ? (
                        <>
                          {efw} {t('tools.pregnancy.grams')}
                          {percentile != null ? (
                            <span className={cn('block text-xs', size === 'normal' ? 'text-slate-500' : 'font-semibold text-rose-700 dark:text-rose-300')}>
                              {t('tools.growth.percentile', { value: formatFetalPercentile(percentile) })}{size !== 'normal' ? ` · ${t(`tools.pregnancy.size.${size}`)}` : ''}
                            </span>
                          ) : null}
                        </>
                      ) : '—'}
                    </td>
                    <td className="py-2 text-slate-600 dark:text-slate-300">
                      {[item.data.presentation && t(`tools.pregnancy.presentation.${item.data.presentation}`), item.data.ultrasound, item.data.notes].filter(Boolean).join(' · ')}
                      {biometry.length ? <bdi dir="ltr" className="block min-w-40 text-xs text-slate-500 tabular-nums">{biometry.join(' · ')}</bdi> : null}
                      {!(item.data.presentation || biometry.length || item.data.ultrasound || item.data.notes) ? '—' : null}
                    </td>
                    <td className="py-2 text-end"><EntryActions id={item.id} onEdit={() => setVisit(item)} confirmText={t('tools.deleteConfirm')} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : ongoing ? <EmptyNote>{t('tools.pregnancy.noVisits')}</EmptyNote> : null}

      <Modal wide open={visit !== null} title={t(visit === 'new' ? 'tools.pregnancy.addVisit' : 'tools.pregnancy.editVisit')} onClose={() => setVisit(null)}>
        {visit ? <VisitForm pregnancy={pregnancy} entry={visit === 'new' ? undefined : visit} onDone={() => setVisit(null)} /> : null}
      </Modal>
    </div>
  )
}

/** Antenatal follow-up: gestational age, due date, the usual checks by week, and each visit. */
export function PregnancyCard({ patientId }: { patientId: string }) {
  const { t } = useTranslation()
  const query = useToolEntries<Pregnancy | PregnancyVisit>('pregnancy', patientId)
  const [editing, setEditing] = useState<ToolEntry<Pregnancy> | 'new' | null>(null)
  const entries = query.data ?? []
  const pregnancies = entries.filter((entry): entry is ToolEntry<Pregnancy> => entry.kind === 'pregnancy').reverse()
  const visitsOf = (id: string) => entries.filter((entry): entry is ToolEntry<PregnancyVisit> => entry.kind === 'visit' && entry.parentId === id)
  const hasOngoing = pregnancies.some((entry) => entry.data.status === 'ongoing')

  return (
    <ToolSection title={t('tools.pregnancy.title')} hint={t('tools.pregnancy.hint')} addLabel={hasOngoing ? undefined : t('tools.pregnancy.add')} onAdd={hasOngoing ? undefined : () => setEditing('new')}>
      {query.isError ? <p className="text-sm text-red-600">{t('common.errorMessage')}</p> : null}
      {pregnancies.map((pregnancy) => (
        <PregnancyPanel key={pregnancy.id} pregnancy={pregnancy} visits={visitsOf(pregnancy.id)} onEdit={() => setEditing(pregnancy)} />
      ))}
      {query.isSuccess && !pregnancies.length ? <EmptyNote>{t('tools.pregnancy.empty')}</EmptyNote> : null}
      <Modal wide open={editing !== null} title={t(editing === 'new' ? 'tools.pregnancy.add' : 'tools.pregnancy.edit')} onClose={() => setEditing(null)}>
        {editing ? <PregnancyForm patientId={patientId} entry={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} /> : null}
      </Modal>
    </ToolSection>
  )
}
