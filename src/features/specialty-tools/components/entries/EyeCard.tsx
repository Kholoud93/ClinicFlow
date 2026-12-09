import { Printer } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../../components/ui/Button.tsx'
import { Input } from '../../../../components/ui/Input.tsx'
import { Modal } from '../../../../components/ui/Modal.tsx'
import { useCurrentClinic } from '../../../../hooks/use-clinic.ts'
import { useSaveToolEntry, useToolEntries } from '../../../../hooks/use-specialty-tools.ts'
import { getApiErrorMessage } from '../../../../lib/api.ts'
import type { EyeExam, Lens, ToolEntry } from '../../../../types/specialty-tools.types.ts'
import { cn } from '../../../../utils/cn.ts'
import { formatDate, todayIso } from '../../../../utils/formatDate.ts'
import { DateInput, EmptyNote, EntryActions, FormFooter, ToolSection } from './shared.tsx'
import { toNumber, toText, isHigh, type Limit } from './entry-utils.ts'
import { MetricTabs, TrendChart } from './TrendChart.tsx'

const IOP_HIGH: Limit = { value: 21 }
const LENS_FIELDS = [
  { key: 'sph', step: '0.25', min: -30, max: 30 },
  { key: 'cyl', step: '0.25', min: -15, max: 15 },
  { key: 'axis', step: '1', min: 0, max: 180 },
  { key: 'add', step: '0.25', min: 0, max: 4 },
] as const
type Side = 'right' | 'left'

/** Lens powers are written with their sign and two decimals: +1.25, −0.50. */
function power(value: number | null, key: keyof Lens) {
  if (value == null) return '—'
  if (key === 'axis') return `${value}°`
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(2)}`
}
const hasLens = (lens: Lens) => Object.values(lens).some((value) => value != null)

function ExamForm({ patientId, entry, onDone }: { patientId: string; entry?: ToolEntry<EyeExam>; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const data = entry?.data
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [text, setText] = useState({ vaRight: data?.vaRight ?? '', vaLeft: data?.vaLeft ?? '', notes: data?.notes ?? '' })
  const [nums, setNums] = useState<Record<string, string>>(() => {
    const values: Record<string, string> = { iopRight: toText(data?.iopRight), iopLeft: toText(data?.iopLeft), pd: toText(data?.pd) }
    for (const side of ['right', 'left'] as const) for (const { key } of LENS_FIELDS) values[`${side}.${key}`] = toText(data?.[side][key])
    return values
  })
  const setNum = (key: string, value: string) => setNums((current) => ({ ...current, [key]: value }))
  const lens = (side: Side): Lens => ({ sph: toNumber(nums[`${side}.sph`]), cyl: toNumber(nums[`${side}.cyl`]), axis: toNumber(nums[`${side}.axis`]), add: toNumber(nums[`${side}.add`]) })
  const empty = !text.vaRight && !text.vaLeft && Object.values(nums).every((value) => !value)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const payload: EyeExam = { ...text, iopRight: toNumber(nums.iopRight), iopLeft: toNumber(nums.iopLeft), right: lens('right'), left: lens('left'), pd: toNumber(nums.pd) }
    save.mutate(
      { id: entry?.id, tool: 'eye', kind: 'exam', patientId, takenOn, data: payload },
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
      <div className="relative overflow-x-auto">
        <table className="w-full text-sm" dir="ltr">
          <thead className="text-xs text-slate-500">
            <tr>
              <th />
              <th className="px-1 py-1 font-medium">{t('tools.eye.va')}</th>
              <th className="px-1 py-1 font-medium">IOP</th>
              {LENS_FIELDS.map(({ key }) => <th key={key} className="px-1 py-1 font-medium">{t(`tools.eye.lens.${key}`)}</th>)}
            </tr>
          </thead>
          <tbody>
            {(['right', 'left'] as const).map((side) => {
              const sideKey = side === 'right' ? 'Right' : 'Left'
              return (
                <tr key={side}>
                  <th className="pe-2 text-start text-xs font-semibold whitespace-nowrap">{t(`tools.eye.${side}`)}</th>
                  <td className="p-1">
                    <input aria-label={`${t('tools.eye.va')} ${t(`tools.eye.${side}`)}`} placeholder="6/6" maxLength={12} className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1.5 dark:border-slate-600 dark:bg-slate-900" value={text[`va${sideKey}`]} onChange={(event) => setText((current) => ({ ...current, [`va${sideKey}`]: event.target.value }))} />
                  </td>
                  <td className="p-1">
                    <input aria-label={`IOP ${t(`tools.eye.${side}`)}`} type="number" step="any" min={3} max={80} className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 dark:border-slate-600 dark:bg-slate-900" value={nums[`iop${sideKey}`]} onChange={(event) => setNum(`iop${sideKey}`, event.target.value)} />
                  </td>
                  {LENS_FIELDS.map(({ key, step, min, max }) => (
                    <td key={key} className="p-1">
                      <input aria-label={`${t(`tools.eye.lens.${key}`)} ${t(`tools.eye.${side}`)}`} type="number" step={step} min={min} max={max} className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1.5 dark:border-slate-600 dark:bg-slate-900" value={nums[`${side}.${key}`]} onChange={(event) => setNum(`${side}.${key}`, event.target.value)} />
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 sm:grid-cols-[13rem_1fr]">
        <Input label={`${t('tools.eye.pd')} (mm)`} type="number" step="0.5" min={40} max={80} value={nums.pd} onChange={(event) => setNum('pd', event.target.value)} />
        <Input label={t('common.notes')} maxLength={500} value={text.notes} onChange={(event) => setText((current) => ({ ...current, notes: event.target.value }))} />
      </div>
      <FormFooter pending={save.isPending} disabled={empty} />
    </form>
  )
}

function LensTable({ exam }: { exam: EyeExam }) {
  const { t } = useTranslation()
  return (
    <table className="w-full border-collapse text-sm" dir="ltr">
      <thead>
        <tr className="text-xs text-slate-500">
          <th />
          {LENS_FIELDS.map(({ key }) => <th key={key} className="border border-slate-200 px-2 py-1 font-medium dark:border-slate-700">{t(`tools.eye.lens.${key}`)}</th>)}
        </tr>
      </thead>
      <tbody>
        {(['right', 'left'] as const).map((side) => (
          <tr key={side}>
            <th className="border border-slate-200 px-2 py-1 text-start text-xs font-semibold dark:border-slate-700">{t(`tools.eye.${side}`)}</th>
            {LENS_FIELDS.map(({ key }) => <td key={key} className="border border-slate-200 px-2 py-1 text-center tabular-nums dark:border-slate-700"><bdi dir="ltr">{power(exam[side][key], key)}</bdi></td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** The glasses prescription sheet. It is only on the page while printing. */
function GlassesPrint({ exam, patientName, onDone }: { exam: ToolEntry<EyeExam>; patientName: string; onDone: () => void }) {
  const { t, i18n } = useTranslation()
  const clinic = useCurrentClinic()
  useEffect(() => {
    const done = () => onDone()
    window.addEventListener('afterprint', done)
    const timer = window.setTimeout(() => window.print(), 50)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('afterprint', done)
    }
  }, [onDone])

  return createPortal(
    <article id="printable-glasses" className="hidden space-y-6 p-8 print:block">
      <header className="border-b border-slate-300 pb-4">
        <h1 className="text-xl font-semibold">{clinic.data?.name}</h1>
        <p className="text-sm">{[clinic.data?.address, clinic.data?.city].filter(Boolean).join(', ')}</p>
        <p className="text-sm"><span dir="ltr">{clinic.data?.phone}</span></p>
      </header>
      <h2 className="text-lg font-semibold">{t('tools.eye.glassesRx')}</h2>
      <p className="text-sm">{t('common.patient')}: <strong>{patientName}</strong> · {formatDate(exam.takenOn, i18n.language)}</p>
      <LensTable exam={exam.data} />
      {exam.data.pd != null ? <p className="text-sm">{t('tools.eye.pd')}: <strong dir="ltr">{exam.data.pd} mm</strong></p> : null}
      {exam.data.notes ? <p className="text-sm">{exam.data.notes}</p> : null}
      <p className="pt-12 text-end text-sm">{t('tools.eye.signature')}: ____________________</p>
    </article>,
    document.body,
  )
}

/** Vision, eye pressure and the glasses prescription, with a printable sheet for the optician. */
export function EyeCard({ patientId, patientName }: { patientId: string; patientName: string }) {
  const { t, i18n } = useTranslation()
  const query = useToolEntries<EyeExam>('eye', patientId)
  const [editing, setEditing] = useState<ToolEntry<EyeExam> | 'new' | null>(null)
  const [printing, setPrinting] = useState<ToolEntry<EyeExam> | null>(null)
  const stopPrinting = useCallback(() => setPrinting(null), [])
  const [side, setSide] = useState<'iopRight' | 'iopLeft'>('iopRight')
  const entries = query.data ?? []
  const newest = [...entries].reverse()
  const lastRx = newest.find((entry) => hasLens(entry.data.right) || hasLens(entry.data.left))
  const lang = i18n.language
  const iopPoints = entries.filter((entry) => entry.data[side] != null).map((entry) => ({ id: entry.id, date: entry.takenOn, value: entry.data[side] as number }))

  return (
    <ToolSection title={t('tools.eye.title')} hint={t('tools.eye.hint')} addLabel={t('tools.eye.add')} onAdd={() => setEditing('new')}>
      {query.isError ? <p className="text-sm text-red-600">{t('common.errorMessage')}</p> : null}
      {lastRx ? (
        <div className="space-y-2 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{t('tools.eye.lastRx', { date: formatDate(lastRx.takenOn, lang) })}</h3>
            <Button variant="secondary" size="sm" onClick={() => setPrinting(lastRx)}>
              <Printer className="size-4" aria-hidden />
              {t('tools.eye.print')}
            </Button>
          </div>
          <LensTable exam={lastRx.data} />
          {lastRx.data.pd != null ? <p className="text-sm text-slate-600 dark:text-slate-300">{t('tools.eye.pd')}: <bdi dir="ltr">{lastRx.data.pd} mm</bdi></p> : null}
        </div>
      ) : null}
      {entries.some((entry) => entry.data.iopRight != null || entry.data.iopLeft != null) ? (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold">{t('tools.eye.iopTrend')}</h3>
          <MetricTabs options={(['iopRight', 'iopLeft'] as const).map((value) => ({ value, label: t(`tools.eye.${value === 'iopRight' ? 'right' : 'left'}`) }))} value={side} onChange={setSide} />
          <TrendChart points={iopPoints} unit="mmHg" high={IOP_HIGH} label={t('tools.chartLabel', { metric: 'IOP' })} empty={t('tools.noData')} />
        </div>
      ) : null}
      {newest.length ? (
        <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {newest.map((entry) => {
            const { data } = entry
            return (
              <li key={entry.id} className="flex items-start justify-between gap-3 py-2">
                <div>
                  <p className="font-medium">{formatDate(entry.takenOn, lang)}</p>
                  <p className="mt-0.5 flex flex-wrap gap-x-3 text-slate-600 dark:text-slate-300">
                    {data.vaRight || data.vaLeft ? <span>{t('tools.eye.va')}: <bdi dir="ltr">R {data.vaRight || '—'} · L {data.vaLeft || '—'}</bdi></span> : null}
                    {data.iopRight != null || data.iopLeft != null ? (
                      <bdi dir="ltr">
                        IOP: R <span className={cn(isHigh(data.iopRight, IOP_HIGH) && 'font-semibold text-rose-700 dark:text-rose-300')}>{data.iopRight ?? '—'}</span>
                        {' · '}L <span className={cn(isHigh(data.iopLeft, IOP_HIGH) && 'font-semibold text-rose-700 dark:text-rose-300')}>{data.iopLeft ?? '—'}</span>
                      </bdi>
                    ) : null}
                    {hasLens(data.right) || hasLens(data.left) ? <span>{t('tools.eye.hasRx')}</span> : null}
                  </p>
                  {data.notes ? <p className="text-xs text-slate-500">{data.notes}</p> : null}
                </div>
                <span className="inline-flex items-center">
                  {hasLens(data.right) || hasLens(data.left) ? (
                    <Button variant="ghost" size="icon" aria-label={t('tools.eye.print')} onClick={() => setPrinting(entry)}>
                      <Printer className="size-4" aria-hidden />
                    </Button>
                  ) : null}
                  <EntryActions id={entry.id} onEdit={() => setEditing(entry)} confirmText={t('tools.deleteConfirm')} />
                </span>
              </li>
            )
          })}
        </ul>
      ) : query.isSuccess ? <EmptyNote>{t('tools.eye.empty')}</EmptyNote> : null}
      <Modal wide open={editing !== null} title={t(editing === 'new' ? 'tools.eye.add' : 'tools.eye.edit')} onClose={() => setEditing(null)}>
        {editing ? <ExamForm patientId={patientId} entry={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} /> : null}
      </Modal>
      {printing ? <GlassesPrint exam={printing} patientName={patientName} onDone={stopPrinting} /> : null}
    </ToolSection>
  )
}
