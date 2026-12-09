import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge } from '../../../../components/ui/Badge.tsx'
import { Button } from '../../../../components/ui/Button.tsx'
import { Input } from '../../../../components/ui/Input.tsx'
import { Modal } from '../../../../components/ui/Modal.tsx'
import { Select } from '../../../../components/ui/Select.tsx'
import { useNow } from '../../../../hooks/use-now.ts'
import { useSaveToolEntry, useToolEntries } from '../../../../hooks/use-specialty-tools.ts'
import { getApiErrorMessage } from '../../../../lib/api.ts'
import type { BodyMark, Cast, ToolEntry } from '../../../../types/specialty-tools.types.ts'
import { cn } from '../../../../utils/cn.ts'
import { formatDate, isoDate, todayIso } from '../../../../utils/formatDate.ts'
import { DateInput, EmptyNote, EntryActions, FormFooter, ToolSection } from './shared.tsx'
import { addDays, daysBetween } from './entry-utils.ts'
import { MetricTabs } from './TrendChart.tsx'

type View = BodyMark['view']
const W = 100
const H = 200

/** A plain outline of a body; marks sit on it by percent of width and height. */
function Silhouette({ view }: { view: View }) {
  const part = 'fill-slate-100 stroke-slate-300 dark:fill-slate-800 dark:stroke-slate-600'
  return (
    <g strokeWidth={0.8}>
      <circle cx={50} cy={15} r={10} className={part} />
      <rect x={45} y={24} width={10} height={8} rx={2} className={part} />
      <rect x={21} y={33} width={10} height={54} rx={5} className={part} transform="rotate(8 26 33)" />
      <rect x={69} y={33} width={10} height={54} rx={5} className={part} transform="rotate(-8 74 33)" />
      <rect x={14} y={84} width={9} height={36} rx={4.5} className={part} transform="rotate(6 18 84)" />
      <rect x={77} y={84} width={9} height={36} rx={4.5} className={part} transform="rotate(-6 82 84)" />
      <rect x={31} y={31} width={38} height={62} rx={9} className={part} />
      <rect x={32} y={88} width={36} height={20} rx={7} className={part} />
      <rect x={33} y={104} width={15} height={50} rx={6} className={part} />
      <rect x={52} y={104} width={15} height={50} rx={6} className={part} />
      <rect x={34} y={150} width={13} height={40} rx={5} className={part} />
      <rect x={53} y={150} width={13} height={40} rx={5} className={part} />
      {view === 'back' ? <line x1={50} x2={50} y1={34} y2={92} strokeDasharray="2 2" className="stroke-slate-300 dark:stroke-slate-600" /> : <circle cx={50} cy={62} r={1} className="fill-slate-300 dark:fill-slate-600" />}
    </g>
  )
}

function MarkForm({ patientId, place, entry, onDone }: { patientId: string; place?: { view: View; x: number; y: number }; entry?: ToolEntry<BodyMark>; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const [label, setLabel] = useState(entry?.data.label ?? '')
  const [note, setNote] = useState(entry?.data.note ?? '')
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const spot = entry?.data ?? place!

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(
      { id: entry?.id, tool: 'body', kind: 'mark', patientId, takenOn, data: { view: spot.view, x: spot.x, y: spot.y, label, note } },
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
      <Input label={t('tools.body.label')} placeholder={t('tools.body.labelHint')} required maxLength={80} value={label} onChange={(event) => setLabel(event.target.value)} />
      <Input label={t('common.notes')} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
      <DateInput label={t('tools.takenOn')} value={takenOn} max={todayIso()} onChange={setTakenOn} />
      <FormFooter pending={save.isPending} disabled={!label.trim()} />
    </form>
  )
}

function CastForm({ patientId, entry, onDone }: { patientId: string; entry?: ToolEntry<Cast>; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [area, setArea] = useState(entry?.data.area ?? '')
  const [type, setType] = useState<Cast['type']>(entry?.data.type ?? 'cast')
  const [removeOn, setRemoveOn] = useState(entry?.data.removeOn ?? addDays(todayIso(), 28))
  const [notes, setNotes] = useState(entry?.data.notes ?? '')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(
      { id: entry?.id, tool: 'body', kind: 'cast', patientId, takenOn, data: { area, type, removeOn, removedOn: entry?.data.removedOn ?? '', notes } },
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
        <Input label={t('tools.body.area')} placeholder={t('tools.body.areaHint')} required minLength={2} maxLength={80} value={area} onChange={(event) => setArea(event.target.value)} />
        <Select label={t('tools.body.type')} options={(['cast', 'splint'] as const).map((value) => ({ value, label: t(`tools.body.castType.${value}`) }))} value={type} onChange={(event) => setType(event.target.value as Cast['type'])} />
        <DateInput label={t('tools.body.appliedOn')} value={takenOn} max={todayIso()} onChange={setTakenOn} />
        <DateInput label={t('tools.body.removeOn')} value={removeOn} onChange={setRemoveOn} />
      </div>
      <div className="flex flex-wrap gap-2">
        {[3, 4, 6].map((weeks) => (
          <Button key={weeks} type="button" variant="ghost" size="sm" onClick={() => setRemoveOn(addDays(takenOn, weeks * 7))}>
            {t('tools.body.afterWeeks', { count: weeks })}
          </Button>
        ))}
      </div>
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={save.isPending} disabled={area.trim().length < 2} />
    </form>
  )
}

/** Where the complaint is, on a body outline (orthopedics, dermatology), and casts with their removal date. */
export function BodyMapCard({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation()
  const query = useToolEntries<BodyMark | Cast>('body', patientId)
  const save = useSaveToolEntry()
  const today = isoDate(useNow())
  const [view, setView] = useState<View>('front')
  const [place, setPlace] = useState<{ view: View; x: number; y: number } | null>(null)
  const [mark, setMark] = useState<ToolEntry<BodyMark> | null>(null)
  const [cast, setCast] = useState<ToolEntry<Cast> | 'new' | null>(null)
  const entries = query.data ?? []
  const marks = entries.filter((entry): entry is ToolEntry<BodyMark> => entry.kind === 'mark')
  const casts = entries.filter((entry): entry is ToolEntry<Cast> => entry.kind === 'cast').reverse()
  const shown = marks.filter((entry) => entry.data.view === view)
  const lang = i18n.language
  const number = (entry: ToolEntry<BodyMark>) => marks.indexOf(entry) + 1
  // On the front view the patient's right side is on the viewer's left.
  const [leftSide, rightSide] = view === 'front' ? ['right', 'left'] : ['left', 'right']

  const removed = (entry: ToolEntry<Cast>) =>
    save.mutate(
      { id: entry.id, tool: 'body', kind: 'cast', patientId, takenOn: entry.takenOn, data: { ...entry.data, removedOn: today } },
      {
        onSuccess: () => toast.success(t('tools.saved')),
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )

  return (
    <ToolSection title={t('tools.body.title')} hint={t('tools.body.hint')}>
      {query.isError ? <p className="text-sm text-red-600">{t('common.errorMessage')}</p> : null}
      <div className="grid gap-5 md:grid-cols-[220px_1fr]">
        <div className="space-y-2">
          <MetricTabs options={(['front', 'back'] as const).map((value) => ({ value, label: t(`tools.body.view.${value}`) }))} value={view} onChange={setView} />
          <div className="relative mx-auto w-full max-w-[220px]" dir="ltr">
            <span className="absolute top-1 left-0 text-[11px] text-slate-500">{t(`tools.body.side.${leftSide}`)}</span>
            <span className="absolute top-1 right-0 text-[11px] text-slate-500">{t(`tools.body.side.${rightSide}`)}</span>
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full cursor-crosshair touch-manipulation"
              role="img"
              aria-label={t('tools.body.mapLabel')}
              onClick={(event) => {
                const box = event.currentTarget.getBoundingClientRect()
                const x = Math.round(((event.clientX - box.left) / box.width) * 1000) / 10
                const y = Math.round(((event.clientY - box.top) / box.height) * 1000) / 10
                setPlace({ view, x, y })
              }}
            >
              <Silhouette view={view} />
              {shown.map((entry) => (
                <g key={entry.id} onClick={(event) => { event.stopPropagation(); setMark(entry) }} className="cursor-pointer">
                  <circle cx={(entry.data.x / 100) * W} cy={(entry.data.y / 100) * H} r={4.5} fill="#e11d48" className="stroke-white dark:stroke-slate-900" strokeWidth={1} />
                  <text x={(entry.data.x / 100) * W} y={(entry.data.y / 100) * H + 2} textAnchor="middle" className="fill-white text-[5px] font-bold">{number(entry)}</text>
                </g>
              ))}
            </svg>
          </div>
          <p className="text-center text-xs text-slate-500">{t('tools.body.tapHint')}</p>
        </div>

        <div className="space-y-5">
          <div>
            <h3 className="mb-2 text-sm font-semibold">{t('tools.body.marks')}</h3>
            {marks.length ? (
              <ol className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {marks.map((entry) => (
                  <li key={entry.id} className="flex items-start justify-between gap-3 py-2">
                    <span className="flex gap-2">
                      <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-rose-600 text-[11px] font-bold text-white">{number(entry)}</span>
                      <span>
                        <span className="font-medium">{entry.data.label}</span>
                        <span className="text-slate-500"> · {t(`tools.body.view.${entry.data.view}`)} · {formatDate(entry.takenOn, lang)}</span>
                        {entry.data.note ? <span className="block text-slate-600 dark:text-slate-300">{entry.data.note}</span> : null}
                      </span>
                    </span>
                    <EntryActions id={entry.id} onEdit={() => setMark(entry)} confirmText={t('tools.deleteConfirm')} />
                  </li>
                ))}
              </ol>
            ) : <EmptyNote>{t('tools.body.noMarks')}</EmptyNote>}
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{t('tools.body.casts')}</h3>
              <Button variant="secondary" size="sm" onClick={() => setCast('new')}>{t('tools.body.addCast')}</Button>
            </div>
            {casts.length ? (
              <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {casts.map((entry) => {
                  const left = daysBetween(today, entry.data.removeOn)
                  const off = Boolean(entry.data.removedOn)
                  return (
                    <li key={entry.id} className="flex flex-wrap items-start justify-between gap-3 py-2">
                      <div>
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{entry.data.area}</span>
                          <Badge>{t(`tools.body.castType.${entry.data.type}`)}</Badge>
                          {off ? <Badge tone="success">{t('tools.body.removedOn', { date: formatDate(entry.data.removedOn, lang) })}</Badge> : null}
                        </p>
                        <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                          {t('tools.body.appliedOn')}: {formatDate(entry.takenOn, lang)} · {t('tools.body.removeOn')}: {formatDate(entry.data.removeOn, lang)}
                          {!off ? (
                            <span className={cn('ms-2 font-semibold', left < 0 ? 'text-rose-700 dark:text-rose-300' : left <= 3 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-500')}>
                              {left < 0 ? t('tools.body.overdue', { count: -left }) : left === 0 ? t('tools.body.today') : t('tools.body.daysLeft', { count: left })}
                            </span>
                          ) : null}
                        </p>
                        {entry.data.notes ? <p className="text-slate-500">{entry.data.notes}</p> : null}
                      </div>
                      <span className="inline-flex items-center gap-1">
                        {!off ? <Button size="sm" variant="secondary" disabled={save.isPending} onClick={() => removed(entry)}>{t('tools.body.markRemoved')}</Button> : null}
                        <EntryActions id={entry.id} onEdit={() => setCast(entry)} confirmText={t('tools.deleteConfirm')} />
                      </span>
                    </li>
                  )
                })}
              </ul>
            ) : <EmptyNote>{t('tools.body.noCasts')}</EmptyNote>}
          </div>
        </div>
      </div>

      <Modal open={place !== null || mark !== null} title={t(mark ? 'tools.body.editMark' : 'tools.body.addMark')} onClose={() => { setPlace(null); setMark(null) }}>
        {place || mark ? <MarkForm key={mark?.id ?? 'new'} patientId={patientId} place={place ?? undefined} entry={mark ?? undefined} onDone={() => { setPlace(null); setMark(null) }} /> : null}
      </Modal>
      <Modal open={cast !== null} title={t(cast === 'new' ? 'tools.body.addCast' : 'tools.body.editCast')} onClose={() => setCast(null)}>
        {cast ? <CastForm patientId={patientId} entry={cast === 'new' ? undefined : cast} onDone={() => setCast(null)} /> : null}
      </Modal>
    </ToolSection>
  )
}
