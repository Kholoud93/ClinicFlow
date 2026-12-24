import { TimeField } from '../../../../components/ui/TimeField.tsx'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge, type BadgeTone } from '../../../../components/ui/Badge.tsx'
import { Input } from '../../../../components/ui/Input.tsx'
import { Modal } from '../../../../components/ui/Modal.tsx'
import { Select } from '../../../../components/ui/Select.tsx'
import { Textarea } from '../../../../components/ui/Textarea.tsx'
import { useSaveToolEntry, useToolEntries } from '../../../../hooks/use-specialty-tools.ts'
import { getApiErrorMessage } from '../../../../lib/api.ts'
import { surgeryChecks, type Operation, type ToolEntry } from '../../../../types/specialty-tools.types.ts'
import { formatDate, formatMoney, todayIso } from '../../../../utils/formatDate.ts'
import { Check, DateInput, EmptyNote, EntryActions, FormFooter, NumberFields, ToolSection } from './shared.tsx'
import { addDays, toNumber, toText } from './entry-utils.ts'

const STATUS_TONE: Record<Operation['status'], BadgeTone> = { planned: 'info', done: 'success', cancelled: 'neutral' }

function OperationForm({ patientId, entry, onDone }: { patientId: string; entry?: ToolEntry<Operation>; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const data = entry?.data
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [name, setName] = useState(data?.name ?? '')
  const [hospital, setHospital] = useState(data?.hospital ?? '')
  const [time, setTime] = useState(data?.time ?? '')
  const [money, setMoney] = useState<Record<string, string>>({ cost: toText(data?.cost), deposit: toText(data?.deposit) })
  const [status, setStatus] = useState<Operation['status']>(data?.status ?? 'planned')
  const [stitchesOn, setStitchesOn] = useState(data?.stitchesOn ?? '')
  const [postOpNotes, setPostOpNotes] = useState(data?.postOpNotes ?? '')
  const [notes, setNotes] = useState(data?.notes ?? '')
  const tooMuch = money.cost !== '' && money.deposit !== '' && Number(money.deposit) > Number(money.cost)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const payload: Operation = {
      name, hospital, time, cost: toNumber(money.cost), deposit: toNumber(money.deposit),
      checklist: data?.checklist ?? { labs: false, fasting: false, consent: false, anesthesia: false, admission: false },
      status, stitchesOn, stitchesRemoved: data?.stitchesRemoved ?? false, postOpNotes, notes,
    }
    save.mutate(
      { id: entry?.id, tool: 'surgery', kind: 'operation', patientId, takenOn, data: payload },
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
      <Input label={t('tools.surgery.name')} required minLength={2} maxLength={160} value={name} onChange={(event) => setName(event.target.value)} />
      <div className="grid gap-3 sm:grid-cols-3">
        <DateInput label={t('tools.surgery.date')} value={takenOn} onChange={setTakenOn} />
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
          {t('tools.surgery.time')}
          <TimeField className="mt-1" value={time} onChange={setTime} aria-label={t('tools.surgery.time')} />
        </label>
        <Input label={t('tools.surgery.hospital')} maxLength={160} value={hospital} onChange={(event) => setHospital(event.target.value)} />
      </div>
      <NumberFields
        columns={2}
        specs={(['cost', 'deposit'] as const).map((key) => ({ key, label: t(`tools.surgery.${key}`), step: '1', min: 0 }))}
        values={money}
        onChange={(key, value) => setMoney((current) => ({ ...current, [key]: value }))}
      />
      {tooMuch ? <p className="text-sm text-rose-700">{t('tools.surgery.depositTooMuch')}</p> : null}
      {entry ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label={t('tools.surgery.statusLabel')}
            options={(['planned', 'done', 'cancelled'] as const).map((value) => ({ value, label: t(`tools.surgery.status.${value}`) }))}
            value={status}
            onChange={(event) => {
              const next = event.target.value as Operation['status']
              setStatus(next)
              // Stitches usually come out 7–14 days after; suggest ten.
              if (next === 'done' && !stitchesOn) setStitchesOn(addDays(takenOn, 10))
            }}
          />
          {status === 'done' ? <DateInput label={t('tools.surgery.stitchesOn')} value={stitchesOn} required={false} onChange={setStitchesOn} /> : null}
        </div>
      ) : null}
      {status === 'done' ? <Textarea label={t('tools.surgery.postOpNotes')} rows={3} maxLength={1000} value={postOpNotes} onChange={(event) => setPostOpNotes(event.target.value)} /> : null}
      <Input label={t('common.notes')} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={save.isPending} disabled={name.trim().length < 2 || tooMuch} />
    </form>
  )
}

function OperationItem({ entry, onEdit }: { entry: ToolEntry<Operation>; onEdit: () => void }) {
  const { t, i18n } = useTranslation()
  const save = useSaveToolEntry()
  const { data } = entry
  const lang = i18n.language
  const ready = surgeryChecks.filter((key) => data.checklist[key]).length
  const update = (patch: Partial<Operation>) =>
    save.mutate(
      { id: entry.id, tool: 'surgery', kind: 'operation', patientId: entry.patientId, takenOn: entry.takenOn, data: { ...data, ...patch } },
      { onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))) },
    )

  return (
    <li className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{data.name}</span>
            <Badge tone={STATUS_TONE[data.status]}>{t(`tools.surgery.status.${data.status}`)}</Badge>
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {[formatDate(entry.takenOn, lang), data.time && <bdi key="time" dir="ltr">{data.time}</bdi>, data.hospital].filter(Boolean).map((part, index) => (
              <span key={index}>{index ? ' · ' : ''}{part}</span>
            ))}
          </p>
          {data.cost != null ? (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {t('tools.surgery.cost')}: {formatMoney(data.cost, lang)}
              {data.deposit != null ? ` · ${t('tools.surgery.deposit')}: ${formatMoney(data.deposit, lang)} · ${t('tools.surgery.remaining')}: ${formatMoney(Math.max(data.cost - data.deposit, 0), lang)}` : ''}
            </p>
          ) : null}
          {data.notes ? <p className="text-sm text-slate-500">{data.notes}</p> : null}
        </div>
        <EntryActions id={entry.id} onEdit={onEdit} confirmText={t('tools.deleteConfirm')} />
      </div>
      {data.status === 'planned' ? (
        <div>
          <p className="mb-2 text-sm font-semibold">
            {t('tools.surgery.checklist')} <span className="font-normal text-slate-500">({ready}/{surgeryChecks.length})</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {surgeryChecks.map((key) => (
              <Check key={key} label={t(`tools.surgery.check.${key}`)} checked={data.checklist[key]} disabled={save.isPending} onChange={(value) => update({ checklist: { ...data.checklist, [key]: value } })} />
            ))}
          </div>
        </div>
      ) : null}
      {data.status === 'done' ? (
        <div className="space-y-2 text-sm">
          {data.stitchesOn ? (
            <div className="flex flex-wrap items-center gap-3">
              <span>{t('tools.surgery.stitchesOn')}: <strong>{formatDate(data.stitchesOn, lang)}</strong></span>
              <Check label={t('tools.surgery.stitchesRemoved')} checked={data.stitchesRemoved} disabled={save.isPending} onChange={(value) => update({ stitchesRemoved: value })} />
            </div>
          ) : null}
          {data.postOpNotes ? <p className="whitespace-pre-line text-slate-600 dark:text-slate-300">{data.postOpNotes}</p> : null}
        </div>
      ) : null}
    </li>
  )
}

/** Booked operations: hospital, cost and deposit, the pre-op checklist, then stitches and post-op notes. */
export function SurgeryCard({ patientId }: { patientId: string }) {
  const { t } = useTranslation()
  const query = useToolEntries<Operation>('surgery', patientId)
  const [editing, setEditing] = useState<ToolEntry<Operation> | 'new' | null>(null)
  const entries = [...(query.data ?? [])].reverse()

  return (
    <ToolSection title={t('tools.surgery.title')} hint={t('tools.surgery.hint')} addLabel={t('tools.surgery.add')} onAdd={() => setEditing('new')}>
      {query.isError ? <p className="text-sm text-red-600">{t('common.errorMessage')}</p> : null}
      {entries.length ? (
        <ul className="space-y-3">
          {entries.map((entry) => <OperationItem key={entry.id} entry={entry} onEdit={() => setEditing(entry)} />)}
        </ul>
      ) : query.isSuccess ? <EmptyNote>{t('tools.surgery.empty')}</EmptyNote> : null}
      <Modal wide open={editing !== null} title={t(editing === 'new' ? 'tools.surgery.add' : 'tools.surgery.edit')} onClose={() => setEditing(null)}>
        {editing ? <OperationForm patientId={patientId} entry={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} /> : null}
      </Modal>
    </ToolSection>
  )
}
