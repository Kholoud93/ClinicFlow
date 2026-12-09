import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Input } from '../../../../components/ui/Input.tsx'
import { Modal } from '../../../../components/ui/Modal.tsx'
import { Select } from '../../../../components/ui/Select.tsx'
import { useSaveToolEntry, useToolEntries } from '../../../../hooks/use-specialty-tools.ts'
import { getApiErrorMessage } from '../../../../lib/api.ts'
import type { LaserSession, ToolEntry } from '../../../../types/specialty-tools.types.ts'
import { formatDate, todayIso } from '../../../../utils/formatDate.ts'
import { DateInput, EmptyNote, EntryActions, FormFooter, NumberFields, ToolSection } from './shared.tsx'
import { toNumber, toText } from './entry-utils.ts'

const SETTINGS = [
  { key: 'fluence', unit: 'J/cm²', step: '0.1', min: 0, max: 200 },
  { key: 'spotMm', unit: 'mm', step: '0.5', min: 0, max: 50 },
  { key: 'pulseMs', unit: 'ms', step: '0.1', min: 0, max: 1000 },
  { key: 'pulses', unit: '', step: '1', min: 0, max: 100000 },
] as const
const SKIN_TYPES = ['I', 'II', 'III', 'IV', 'V', 'VI'] as const

const sameArea = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

function SessionForm({ patientId, entry, history, onDone }: { patientId: string; entry?: ToolEntry<LaserSession>; history: ToolEntry<LaserSession>[]; onDone: () => void }) {
  const { t, i18n } = useTranslation()
  const save = useSaveToolEntry()
  const last = history.at(-1)?.data
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [area, setArea] = useState(entry?.data.area ?? '')
  const [device, setDevice] = useState(entry?.data.device ?? last?.device ?? '')
  const [skinType, setSkinType] = useState<LaserSession['skinType']>(entry?.data.skinType ?? last?.skinType ?? '')
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(SETTINGS.map(({ key }) => [key, toText(entry?.data[key])])))
  const [reaction, setReaction] = useState(entry?.data.reaction ?? '')
  const [notes, setNotes] = useState(entry?.data.notes ?? '')
  const [copiedFrom, setCopiedFrom] = useState<string | null>(null)
  const areas = [...new Set(history.map((item) => item.data.area))]

  /** Starts from the last session on the same area, so the doctor only adjusts. */
  const pickArea = (value: string) => {
    setArea(value)
    if (entry) return
    const previous = history.findLast((item) => sameArea(item.data.area, value))
    if (!previous) return
    setValues(Object.fromEntries(SETTINGS.map(({ key }) => [key, toText(previous.data[key])])))
    if (previous.data.device) setDevice(previous.data.device)
    setCopiedFrom(previous.takenOn)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const data = { ...Object.fromEntries(SETTINGS.map(({ key }) => [key, toNumber(values[key])])), area, device, skinType, reaction, notes }
    save.mutate(
      { id: entry?.id, tool: 'laser', kind: 'session', patientId, takenOn, data },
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
        <Input label={t('tools.laser.area')} placeholder={t('tools.laser.areaHint')} required minLength={2} maxLength={80} list="laser-areas" value={area} onChange={(event) => pickArea(event.target.value)} />
        <datalist id="laser-areas">{areas.map((item) => <option key={item} value={item} />)}</datalist>
        <Input label={t('tools.laser.device')} maxLength={80} value={device} onChange={(event) => setDevice(event.target.value)} />
        <Select
          label={t('tools.laser.skinType')}
          options={[{ value: '', label: '—' }, ...SKIN_TYPES.map((value) => ({ value, label: `${t('tools.laser.skin')} ${value}` }))]}
          value={skinType}
          onChange={(event) => setSkinType(event.target.value as LaserSession['skinType'])}
        />
      </div>
      {copiedFrom ? <p className="rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-800 dark:bg-teal-950 dark:text-teal-200">{t('tools.laser.copied', { date: formatDate(copiedFrom, i18n.language) })}</p> : null}
      <NumberFields
        columns={4}
        specs={SETTINGS.map((spec) => ({ ...spec, unit: spec.unit || undefined, label: t(`tools.laser.${spec.key}`) }))}
        values={values}
        onChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))}
      />
      <Input label={t('tools.laser.reaction')} placeholder={t('tools.laser.reactionHint')} maxLength={500} value={reaction} onChange={(event) => setReaction(event.target.value)} />
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={save.isPending} disabled={area.trim().length < 2} />
    </form>
  )
}

/** Laser and device sessions: the settings used on each area, carried over to the next session. */
export function LaserCard({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation()
  const query = useToolEntries<LaserSession>('laser', patientId)
  const [editing, setEditing] = useState<ToolEntry<LaserSession> | 'new' | null>(null)
  const entries = query.data ?? []
  const lang = i18n.language
  const sessionsByArea = new Map<string, number>()
  const numbered = entries.map((entry) => {
    const key = entry.data.area.trim().toLowerCase()
    const count = (sessionsByArea.get(key) ?? 0) + 1
    sessionsByArea.set(key, count)
    return { entry, count }
  }).reverse()

  return (
    <ToolSection title={t('tools.laser.title')} hint={t('tools.laser.hint')} addLabel={t('tools.laser.add')} onAdd={() => setEditing('new')}>
      {query.isError ? <p className="text-sm text-red-600">{t('common.errorMessage')}</p> : null}
      {numbered.length ? (
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="py-2 text-start font-medium">{t('tools.takenOn')}</th>
                <th className="py-2 text-start font-medium">{t('tools.laser.area')}</th>
                <th className="py-2 text-start font-medium">{t('tools.laser.device')}</th>
                <th className="py-2 text-start font-medium">{t('tools.laser.settings')}</th>
                <th className="py-2 text-start font-medium">{t('tools.laser.reaction')}</th>
                <th><span className="sr-only">{t('common.actions')}</span></th>
              </tr>
            </thead>
            <tbody>
              {numbered.map(({ entry, count }) => (
                <tr key={entry.id} className="border-t border-slate-100 align-top dark:border-slate-800">
                  <td className="py-2 whitespace-nowrap">{formatDate(entry.takenOn, lang)}</td>
                  <td className="py-2">
                    <span className="font-medium">{entry.data.area}</span>
                    <span className="block text-xs text-slate-500">{t('tools.laser.sessionNumber', { count })}{entry.data.skinType ? ` · ${t('tools.laser.skin')} ${entry.data.skinType}` : ''}</span>
                  </td>
                  <td className="py-2">{entry.data.device || '—'}</td>
                  <td className="py-2 tabular-nums">
                    <bdi dir="ltr" className="whitespace-nowrap">
                      {SETTINGS.filter(({ key }) => entry.data[key] != null).map(({ key, unit }) => `${entry.data[key]}${unit ? ` ${unit}` : ` ${t('tools.laser.pulsesShort')}`}`).join(' · ') || '—'}
                    </bdi>
                  </td>
                  <td className="py-2 text-slate-600 dark:text-slate-300">{[entry.data.reaction, entry.data.notes].filter(Boolean).join(' · ') || '—'}</td>
                  <td className="py-2 text-end"><EntryActions id={entry.id} onEdit={() => setEditing(entry)} confirmText={t('tools.deleteConfirm')} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : query.isSuccess ? <EmptyNote>{t('tools.laser.empty')}</EmptyNote> : null}
      <Modal wide open={editing !== null} title={t(editing === 'new' ? 'tools.laser.add' : 'tools.laser.edit')} onClose={() => setEditing(null)}>
        {editing ? <SessionForm patientId={patientId} entry={editing === 'new' ? undefined : editing} history={entries} onDone={() => setEditing(null)} /> : null}
      </Modal>
    </ToolSection>
  )
}
