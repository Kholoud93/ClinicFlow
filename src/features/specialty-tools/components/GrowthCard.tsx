import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { DateField } from '../../../components/ui/DateField.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useAddGrowth, useGrowth, useRemoveGrowth } from '../../../hooks/use-specialty-tools.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, todayIso } from '../../../utils/formatDate.ts'
import { growthMetrics, type GrowthMetric } from '../../../types/specialty-tools.types.ts'
import { GrowthChart } from './GrowthChart.tsx'
import { formatPercentile, percentileOf } from '../growth-percentiles.ts'

const numberOrNull = (value: string) => (value.trim() === '' ? null : Number(value))

function GrowthForm({ patientId, onDone }: { patientId: string; onDone: () => void }) {
  const { t } = useTranslation()
  const add = useAddGrowth()
  const [takenOn, setTakenOn] = useState(todayIso())
  const [weight, setWeight] = useState('')
  const [height, setHeight] = useState('')
  const [head, setHead] = useState('')
  const [notes, setNotes] = useState('')
  const empty = !weight && !height && !head

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        add.mutate(
          { patientId, takenOn, weightKg: numberOrNull(weight), heightCm: numberOrNull(height), headCm: numberOrNull(head), notes },
          {
            onSuccess: () => {
              toast.success(t('tools.growth.saved'))
              onDone()
            },
            onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
          },
        )
      }}
    >
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-slate-700 dark:text-slate-200">{t('tools.takenOn')}</span>
        <DateField aria-label={t('tools.takenOn')} value={takenOn} max={todayIso()} required onChange={(event) => setTakenOn(event.target.value)} />
      </label>
      <div className="grid gap-4 sm:grid-cols-3">
        <Input label={`${t('tools.growth.weightKg')} (${t('tools.growth.unit.weightKg')})`} type="number" inputMode="decimal" step="0.01" min="0.3" max="250" value={weight} onChange={(event) => setWeight(event.target.value)} />
        <Input label={`${t('tools.growth.heightCm')} (${t('tools.growth.unit.heightCm')})`} type="number" inputMode="decimal" step="0.1" min="20" max="250" value={height} onChange={(event) => setHeight(event.target.value)} />
        <Input label={`${t('tools.growth.headCm')} (${t('tools.growth.unit.headCm')})`} type="number" inputMode="decimal" step="0.1" min="20" max="80" value={head} onChange={(event) => setHead(event.target.value)} />
      </div>
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <div className="flex justify-end">
        <Button type="submit" disabled={empty || add.isPending}>{t('common.save')}</Button>
      </div>
    </form>
  )
}

/** A child's weight, height, head size and BMI over time. */
export function GrowthCard({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation()
  const growth = useGrowth(patientId)
  const remove = useRemoveGrowth(patientId)
  const [adding, setAdding] = useState(false)
  const [metric, setMetric] = useState<GrowthMetric>('weightKg')
  const entries = growth.data?.entries ?? []
  const latest = entries.at(-1)
  const sex = growth.data?.gender ?? ''
  const ageLabel = (months: number) =>
    months < 24 ? t('tools.growth.ageMonths', { count: months }) : t('tools.growth.ageYears', { years: Math.floor(months / 12), months: months % 12 })

  return (
    <section className={cn(cardClass, 'p-5')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{t('tools.growth.title')}</h2>
          <p className="mt-1 text-sm text-slate-500">
            {growth.data?.dateOfBirth ? t('tools.growth.hint') : t('tools.growth.noBirthDate')}
          </p>
        </div>
        <Button variant="secondary" onClick={() => setAdding(true)}>{t('tools.growth.add')}</Button>
      </div>

      {growth.isError ? <p className="mt-4 text-sm text-red-600">{t('common.errorMessage')}</p> : null}
      {latest ? (
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {growthMetrics.map((key) => {
            const last = [...entries].reverse().find((entry) => entry[key] != null)
            const percentile = last ? percentileOf(sex, key, last.ageMonths, last[key]) : null
            return (
              <div key={key} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <dt className="text-xs text-slate-500">{t(`tools.growth.${key}`)}</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">
                  {last ? last[key] : '—'} <span className="text-xs font-normal text-slate-500">{last ? t(`tools.growth.unit.${key}`) : ''}</span>
                </dd>
                {percentile != null ? <dd className="mt-0.5 text-xs text-teal-700 dark:text-teal-300">{t('tools.growth.percentile', { value: formatPercentile(percentile) })}</dd> : null}
              </div>
            )
          })}
        </dl>
      ) : growth.isSuccess ? (
        <p className="mt-4 text-sm text-slate-500">{t('tools.growth.empty')}</p>
      ) : null}

      {entries.length ? (
        <>
          <div className="mt-5 flex flex-wrap gap-1" role="tablist">
            {growthMetrics.map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={metric === key}
                onClick={() => setMetric(key)}
                className={cn('rounded-full px-3 py-1 text-sm', metric === key ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200')}
              >
                {t(`tools.growth.${key}`)}
              </button>
            ))}
          </div>
          <div className="mt-3">
            <GrowthChart entries={entries} metric={metric} unit={t(`tools.growth.unit.${metric}`)} ageLabel={ageLabel} sex={sex} />
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-start text-xs text-slate-500">
                <tr>
                  <th className="py-2 text-start font-medium">{t('tools.takenOn')}</th>
                  <th className="py-2 text-start font-medium">{t('tools.growth.age')}</th>
                  {growthMetrics.map((key) => <th key={key} className="py-2 text-start font-medium">{t(`tools.growth.${key}`)}</th>)}
                  <th><span className="sr-only">{t('common.actions')}</span></th>
                </tr>
              </thead>
              <tbody>
                {[...entries].reverse().map((entry) => (
                  <tr key={entry.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-2">{formatDate(entry.takenOn, i18n.language)}</td>
                    <td className="py-2 text-slate-600 dark:text-slate-300">{entry.ageMonths != null ? ageLabel(entry.ageMonths) : '—'}</td>
                    {growthMetrics.map((key) => <td key={key} className="py-2 tabular-nums">{entry[key] ?? '—'}</td>)}
                    <td className="py-2 text-end">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t('common.delete')}
                        disabled={remove.isPending}
                        onClick={() => {
                          if (window.confirm(t('tools.growth.deleteConfirm'))) {
                            remove.mutate(entry.id, { onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))) })
                          }
                        }}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-slate-500">{sex ? t('tools.growth.percentileNote') : t('tools.growth.percentileNoSex')}</p>
        </>
      ) : null}

      <Modal open={adding} title={t('tools.growth.add')} onClose={() => setAdding(false)}>
        {adding ? <GrowthForm patientId={patientId} onDone={() => setAdding(false)} /> : null}
      </Modal>
    </section>
  )
}
