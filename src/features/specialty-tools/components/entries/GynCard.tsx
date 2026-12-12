import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge, type BadgeTone } from '../../../../components/ui/Badge.tsx'
import { Button } from '../../../../components/ui/Button.tsx'
import { Input } from '../../../../components/ui/Input.tsx'
import { Modal } from '../../../../components/ui/Modal.tsx'
import { Select } from '../../../../components/ui/Select.tsx'
import { useNow } from '../../../../hooks/use-now.ts'
import { useSaveToolEntry, useToolEntries } from '../../../../hooks/use-specialty-tools.ts'
import { getApiErrorMessage } from '../../../../lib/api.ts'
import { contraceptionMethods, type Contraception, type ContraceptionMethod, type GynCycle, type PapSmear, type ToolEntry } from '../../../../types/specialty-tools.types.ts'
import { formatDate, isoDate, todayIso } from '../../../../utils/formatDate.ts'
import { Check, DateInput, EmptyNote, EntryActions, FormFooter, NumberFields, ToolSection } from './shared.tsx'
import { addDays, daysBetween, toNumber, toText } from './entry-utils.ts'

type Kind = 'cycle' | 'contraception' | 'pap'
type Editing = { kind: Kind; entry?: ToolEntry<GynCycle | Contraception | PapSmear> } | null
type Options = { value: string; label: string }[]

/** How long each method usually lasts, in months; none for the pill. Only a suggestion the doctor can change. */
const METHOD_MONTHS: Record<ContraceptionMethod, number | null> = { 'iud-copper': 120, 'iud-hormonal': 60, implant: 36, injection: 3, pills: null, other: null }

/** When to repeat the smear by its result, in months; the doctor can change it. */
const PAP_MONTHS: Record<PapSmear['result'], number> = { '': 36, normal: 36, ascus: 12, lsil: 12, hsil: 6, other: 12 }

const addMonths = (date: string, months: number) => addDays(date, Math.round(months * 30.44))

function useSave(onDone: () => void) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const submit = (entry: Parameters<typeof save.mutate>[0]) =>
    save.mutate(entry, {
      onSuccess: () => {
        toast.success(t('tools.saved'))
        onDone()
      },
      onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
    })
  return { submit, pending: save.isPending }
}

function CycleForm({ patientId, entry, onDone }: { patientId: string; entry?: ToolEntry<GynCycle>; onDone: () => void }) {
  const { t } = useTranslation()
  const { submit, pending } = useSave(onDone)
  const data = entry?.data
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [lmp, setLmp] = useState(data?.lmp ?? '')
  const [values, setValues] = useState<Record<string, string>>({ cycleDays: toText(data?.cycleDays), periodDays: toText(data?.periodDays) })
  const [pattern, setPattern] = useState<GynCycle['pattern']>(data?.pattern ?? '')
  const [flow, setFlow] = useState<GynCycle['flow']>(data?.flow ?? '')
  const [painful, setPainful] = useState(data?.painful ?? false)
  const [notes, setNotes] = useState(data?.notes ?? '')
  const patternOptions: Options = (['', 'regular', 'irregular', 'amenorrhea', 'menopause'] as const).map((value) => ({ value, label: t(`tools.gyn.pattern.${value || 'none'}`) }))
  const flowOptions: Options = (['', 'light', 'normal', 'heavy'] as const).map((value) => ({ value, label: t(`tools.gyn.flow.${value || 'none'}`) }))

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    const payload: GynCycle = { lmp, cycleDays: toNumber(values.cycleDays), periodDays: toNumber(values.periodDays), pattern, flow, painful, notes }
    submit({ id: entry?.id, tool: 'pregnancy', kind: 'cycle', patientId, takenOn, data: payload })
  }

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      <div className="grid gap-3 sm:grid-cols-2">
        <DateInput label={t('tools.takenOn')} value={takenOn} max={todayIso()} onChange={setTakenOn} />
        <DateInput label={t('tools.gyn.lmp')} value={lmp} max={todayIso()} required={false} onChange={setLmp} />
      </div>
      <NumberFields
        columns={2}
        specs={[
          { key: 'cycleDays', label: t('tools.gyn.cycleDays'), unit: t('tools.gyn.days'), step: '1', min: 10, max: 120 },
          { key: 'periodDays', label: t('tools.gyn.periodDays'), unit: t('tools.gyn.days'), step: '1', min: 1, max: 20 },
        ]}
        values={values}
        onChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label={t('tools.gyn.patternLabel')} options={patternOptions} value={pattern} onChange={(event) => setPattern(event.target.value as GynCycle['pattern'])} />
        <Select label={t('tools.gyn.flowLabel')} options={flowOptions} value={flow} onChange={(event) => setFlow(event.target.value as GynCycle['flow'])} />
      </div>
      <Check label={t('tools.gyn.painful')} checked={painful} onChange={setPainful} />
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={pending} />
    </form>
  )
}

function ContraceptionForm({ patientId, entry, onDone }: { patientId: string; entry?: ToolEntry<Contraception>; onDone: () => void }) {
  const { t } = useTranslation()
  const { submit, pending } = useSave(onDone)
  const data = entry?.data
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [method, setMethod] = useState<ContraceptionMethod>(data?.method ?? 'iud-copper')
  const [changeOn, setChangeOn] = useState(data?.changeOn ?? addMonths(todayIso(), METHOD_MONTHS['iud-copper'] as number))
  const [removedOn, setRemovedOn] = useState(data?.removedOn ?? '')
  const [notes, setNotes] = useState(data?.notes ?? '')
  const methodOptions: Options = contraceptionMethods.map((value) => ({ value, label: t(`tools.gyn.method.${value}`) }))
  const suggest = (start: string, next: ContraceptionMethod) => {
    const months = METHOD_MONTHS[next]
    setChangeOn(months && start ? addMonths(start, months) : '')
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    submit({ id: entry?.id, tool: 'pregnancy', kind: 'contraception', patientId, takenOn, data: { method, changeOn, removedOn, notes } })
  }

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label={t('tools.gyn.methodLabel')} options={methodOptions} value={method} onChange={(event) => {
          const next = event.target.value as ContraceptionMethod
          setMethod(next)
          if (!entry) suggest(takenOn, next)
        }} />
        <DateInput label={t('tools.gyn.startedOn')} value={takenOn} max={todayIso()} onChange={(value) => {
          setTakenOn(value)
          if (!entry) suggest(value, method)
        }} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <DateInput label={t('tools.gyn.changeOn')} value={changeOn} required={false} onChange={setChangeOn} />
        {entry ? <DateInput label={t('tools.gyn.removedOn')} value={removedOn} max={todayIso()} required={false} onChange={setRemovedOn} /> : null}
      </div>
      {!entry ? <p className="text-xs text-slate-500">{t('tools.gyn.changeHint')}</p> : null}
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={pending} />
    </form>
  )
}

function PapForm({ patientId, entry, onDone }: { patientId: string; entry?: ToolEntry<PapSmear>; onDone: () => void }) {
  const { t } = useTranslation()
  const { submit, pending } = useSave(onDone)
  const data = entry?.data
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [result, setResult] = useState<PapSmear['result']>(data?.result ?? 'normal')
  const [hpv, setHpv] = useState<PapSmear['hpv']>(data?.hpv ?? '')
  const [nextOn, setNextOn] = useState(data?.nextOn ?? addMonths(todayIso(), PAP_MONTHS.normal))
  const [notes, setNotes] = useState(data?.notes ?? '')
  const resultOptions: Options = (['', 'normal', 'ascus', 'lsil', 'hsil', 'other'] as const).map((value) => ({ value, label: t(`tools.gyn.result.${value || 'none'}`) }))
  const hpvOptions: Options = (['', 'negative', 'positive'] as const).map((value) => ({ value, label: t(`tools.gyn.hpv.${value || 'none'}`) }))

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    submit({ id: entry?.id, tool: 'pregnancy', kind: 'pap', patientId, takenOn, data: { result, hpv, nextOn, notes } })
  }

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      <div className="grid gap-3 sm:grid-cols-2">
        <DateInput label={t('tools.gyn.papOn')} value={takenOn} max={todayIso()} onChange={(value) => {
          setTakenOn(value)
          if (!entry && value) setNextOn(addMonths(value, PAP_MONTHS[result]))
        }} />
        <Select label={t('tools.gyn.resultLabel')} options={resultOptions} value={result} onChange={(event) => {
          const next = event.target.value as PapSmear['result']
          setResult(next)
          if (!entry && takenOn) setNextOn(addMonths(takenOn, PAP_MONTHS[next]))
        }} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label={t('tools.gyn.hpvLabel')} options={hpvOptions} value={hpv} onChange={(event) => setHpv(event.target.value as PapSmear['hpv'])} />
        <DateInput label={t('tools.gyn.nextOn')} value={nextOn} required={false} onChange={setNextOn} />
      </div>
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={pending} />
    </form>
  )
}

/** A date to come: late, due within a month, or later. */
function DueBadge({ date, today }: { date: string; today: string }) {
  const { t, i18n } = useTranslation()
  const days = daysBetween(today, date)
  const tone: BadgeTone = days < 0 ? 'danger' : days <= 30 ? 'warning' : 'neutral'
  const text = days < 0 ? t('tools.gyn.overdue', { date: formatDate(date, i18n.language) }) : t('tools.gyn.dueOn', { date: formatDate(date, i18n.language) })
  return <Badge tone={tone}>{text}</Badge>
}

function Block({ title, onAdd, addLabel, children }: { title: string; onAdd: () => void; addLabel: string; children: ReactNode }) {
  return (
    <div className="space-y-2 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <Button variant="ghost" size="sm" onClick={onAdd}>{addLabel}</Button>
      </div>
      {children}
    </div>
  )
}

/** Gynecology outside pregnancy: the cycle, contraception with its change date, and the Pap smear with its next date. */
export function GynCard({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const today = isoDate(useNow())
  const query = useToolEntries<GynCycle | Contraception | PapSmear>('pregnancy', patientId)
  const [editing, setEditing] = useState<Editing>(null)
  const entries = query.data ?? []
  const cycles = entries.filter((entry): entry is ToolEntry<GynCycle> => entry.kind === 'cycle').reverse()
  const methods = entries.filter((entry): entry is ToolEntry<Contraception> => entry.kind === 'contraception').reverse()
  const paps = entries.filter((entry): entry is ToolEntry<PapSmear> => entry.kind === 'pap').reverse()
  const current = methods.find((entry) => !entry.data.removedOn)
  const close = () => setEditing(null)

  const cycleText = (data: GynCycle) => [
    data.pattern && t(`tools.gyn.pattern.${data.pattern}`),
    data.cycleDays != null && t('tools.gyn.everyDays', { count: data.cycleDays }),
    data.periodDays != null && t('tools.gyn.lastsDays', { count: data.periodDays }),
    data.flow && t(`tools.gyn.flow.${data.flow}`),
    data.painful && t('tools.gyn.painful'),
    data.lmp && `${t('tools.gyn.lmpShort')} ${formatDate(data.lmp, lang)}`,
    data.notes,
  ].filter(Boolean).join(' · ')

  return (
    <ToolSection title={t('tools.gyn.title')} hint={t('tools.gyn.hint')}>
      {query.isError ? <p className="text-sm text-red-600">{t('common.errorMessage')}</p> : null}

      <Block title={t('tools.gyn.cycle')} addLabel={t('tools.gyn.addCycle')} onAdd={() => setEditing({ kind: 'cycle' })}>
        {cycles.length ? (
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {cycles.slice(0, 4).map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-2 py-2">
                <span><span className="text-slate-500">{formatDate(entry.takenOn, lang)}:</span> {cycleText(entry.data) || '—'}</span>
                <EntryActions id={entry.id} onEdit={() => setEditing({ kind: 'cycle', entry })} confirmText={t('tools.deleteConfirm')} />
              </li>
            ))}
          </ul>
        ) : <EmptyNote>{t('tools.gyn.noCycle')}</EmptyNote>}
      </Block>

      <Block title={t('tools.gyn.contraception')} addLabel={t('tools.gyn.addMethod')} onAdd={() => setEditing({ kind: 'contraception' })}>
        {current ? (
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-base font-semibold">{t(`tools.gyn.method.${current.data.method}`)}</span>
              <span className="text-slate-500">{t('tools.gyn.since', { date: formatDate(current.takenOn, lang) })}</span>
              {current.data.changeOn ? <DueBadge date={current.data.changeOn} today={today} /> : null}
              {current.data.notes ? <span className="text-slate-500">{current.data.notes}</span> : null}
            </div>
            <EntryActions id={current.id} onEdit={() => setEditing({ kind: 'contraception', entry: current })} confirmText={t('tools.deleteConfirm')} />
          </div>
        ) : <EmptyNote>{t('tools.gyn.noMethod')}</EmptyNote>}
        {methods.some((entry) => entry !== current) ? (
          <ul className="divide-y divide-slate-100 border-t border-slate-100 text-sm dark:divide-slate-800 dark:border-slate-800">
            {methods.filter((entry) => entry !== current).map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-2 py-2">
                <span>
                  {t(`tools.gyn.method.${entry.data.method}`)} · {formatDate(entry.takenOn, lang)}
                  {entry.data.removedOn ? ` – ${formatDate(entry.data.removedOn, lang)}` : ''}
                  {entry.data.notes ? <span className="text-slate-500"> · {entry.data.notes}</span> : null}
                </span>
                <EntryActions id={entry.id} onEdit={() => setEditing({ kind: 'contraception', entry })} confirmText={t('tools.deleteConfirm')} />
              </li>
            ))}
          </ul>
        ) : null}
      </Block>

      <Block title={t('tools.gyn.pap')} addLabel={t('tools.gyn.addPap')} onAdd={() => setEditing({ kind: 'pap' })}>
        {paps[0] ? (
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-base font-semibold">{t(`tools.gyn.result.${paps[0].data.result || 'none'}`)}</span>
              <span className="text-slate-500">{formatDate(paps[0].takenOn, lang)}</span>
              {paps[0].data.hpv ? <Badge tone={paps[0].data.hpv === 'positive' ? 'danger' : 'success'}>{t(`tools.gyn.hpv.${paps[0].data.hpv}`)}</Badge> : null}
              {paps[0].data.nextOn ? <DueBadge date={paps[0].data.nextOn} today={today} /> : null}
              {paps[0].data.notes ? <span className="text-slate-500">{paps[0].data.notes}</span> : null}
            </div>
            <EntryActions id={paps[0].id} onEdit={() => setEditing({ kind: 'pap', entry: paps[0] })} confirmText={t('tools.deleteConfirm')} />
          </div>
        ) : <EmptyNote>{t('tools.gyn.noPap')}</EmptyNote>}
        {paps.length > 1 ? (
          <ul className="divide-y divide-slate-100 border-t border-slate-100 text-sm dark:divide-slate-800 dark:border-slate-800">
            {paps.slice(1).map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-2 py-2">
                <span>
                  {formatDate(entry.takenOn, lang)} · {t(`tools.gyn.result.${entry.data.result || 'none'}`)}
                  {entry.data.notes ? <span className="text-slate-500"> · {entry.data.notes}</span> : null}
                </span>
                <EntryActions id={entry.id} onEdit={() => setEditing({ kind: 'pap', entry })} confirmText={t('tools.deleteConfirm')} />
              </li>
            ))}
          </ul>
        ) : null}
      </Block>

      <Modal wide open={editing !== null} title={editing ? t(`tools.gyn.${editing.entry ? 'edit' : 'add'}.${editing.kind}`) : ''} onClose={close}>
        {editing?.kind === 'cycle' ? <CycleForm patientId={patientId} entry={editing.entry as ToolEntry<GynCycle> | undefined} onDone={close} /> : null}
        {editing?.kind === 'contraception' ? <ContraceptionForm patientId={patientId} entry={editing.entry as ToolEntry<Contraception> | undefined} onDone={close} /> : null}
        {editing?.kind === 'pap' ? <PapForm patientId={patientId} entry={editing.entry as ToolEntry<PapSmear> | undefined} onDone={close} /> : null}
      </Modal>
    </ToolSection>
  )
}
