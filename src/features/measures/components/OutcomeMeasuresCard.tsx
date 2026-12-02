import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useCancelMeasureRequest, useCurrentClinic, useMeasureRequests, useMeasures } from '../../../hooks/use-clinic.ts'
import { measureDefinitions, measureIds, type MeasureId, type MeasureResponse } from '../../../types/measure.types.ts'
import type { Patient } from '../../../types/patient.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, formatTimestamp } from '../../../utils/formatDate.ts'
import { MeasureTrendChart } from './MeasureTrendChart.tsx'
import { RecordMeasureForm } from './RecordMeasureForm.tsx'
import { SendMeasureLink } from './SendMeasureLink.tsx'
import { SeverityBadge } from './SeverityBadge.tsx'

function MeasurePanel({ measure, responses }: { measure: MeasureId; responses: MeasureResponse[] }) {
  const { t, i18n } = useTranslation()
  const latest = responses[0]
  const first = responses.at(-1)
  const change = latest && first && latest.id !== first.id ? latest.score - first.score : null

  return (
    <article className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">
          {t(`measures.${measure}.name`)} <span className="font-normal text-slate-500">· {t(`measures.${measure}.about`)}</span>
        </h3>
        {latest ? (
          <p className="flex items-center gap-2 text-sm">
            <span className="text-lg font-semibold tabular-nums">{latest.score}</span>
            <span className="text-slate-500">/ {measureDefinitions[measure].maxScore}</span>
            <SeverityBadge severity={latest.severity} />
          </p>
        ) : null}
      </div>
      {latest ? (
        <>
          <p className="mt-1 text-xs text-slate-500">
            {t('measures.latestOn', { date: formatDate(latest.takenOn, i18n.language) })}
            {change !== null && first
              ? ` · ${t(change < 0 ? 'measures.down' : change > 0 ? 'measures.up' : 'measures.same', { count: Math.abs(change), date: formatDate(first.takenOn, i18n.language) })}`
              : ''}
          </p>
          <div className="mt-3">
            <MeasureTrendChart measure={measure} responses={responses} />
          </div>
        </>
      ) : (
        <p className="mt-2 text-sm text-slate-500">{t('measures.none')}</p>
      )}
    </article>
  )
}

/** PHQ-9 / GAD-7 results for the care team, with the trend and the safety item. */
export function OutcomeMeasuresCard({ patient }: { patient: Patient }) {
  const { t, i18n } = useTranslation()
  const clinic = useCurrentClinic()
  const measures = useMeasures(patient.id)
  const requests = useMeasureRequests(patient.id)
  const cancel = useCancelMeasureRequest()
  const [recording, setRecording] = useState<MeasureId | null>(null)
  const [sending, setSending] = useState(false)
  const all = measures.data ?? []
  const byMeasure = (measure: MeasureId) => all.filter((item) => item.measure === measure)
  const latestPhq = byMeasure('phq9')[0]
  const openLinks = (requests.data ?? []).filter((item) => item.status === 'open')

  return (
    <section className={cn(cardClass, 'p-5')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{t('measures.title')}</h2>
          <p className="mt-1 text-sm text-slate-500">{t('measures.description')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {measureIds.map((item) => (
            <Button key={item} variant="secondary" size="sm" onClick={() => setRecording(item)}>
              {t('measures.record', { measure: t(`measures.${item}.name`) })}
            </Button>
          ))}
          <Button size="sm" onClick={() => setSending(true)}>{t('measures.link.send')}</Button>
        </div>
      </div>

      {latestPhq && latestPhq.safetyAnswer > 0 ? (
        <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          <strong className="font-semibold">{t('measures.safetyTitle')}</strong>{' '}
          {t('measures.safetyMessage', {
            date: formatDate(latestPhq.takenOn, i18n.language),
            answer: t(`measures.options.${latestPhq.safetyAnswer}`),
          })}
        </p>
      ) : null}

      {openLinks.length > 0 ? (
        <ul className="mt-4 space-y-2">
          {openLinks.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/60">
              <span>
                {t('measures.link.waiting', {
                  measures: item.measures.map((entry) => t(`measures.${entry}.name`)).join(' + '),
                  date: formatTimestamp(item.createdAt, i18n.language),
                })}
              </span>
              <Button
                variant="ghost"
                size="sm"
                disabled={cancel.isPending}
                onClick={() => cancel.mutate(item.id, { onSuccess: () => toast.success(t('measures.link.cancelled')) })}
              >
                {t('measures.link.cancel')}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      {measures.isLoading ? null : (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {measureIds.map((item) => (
            <MeasurePanel key={item} measure={item} responses={byMeasure(item)} />
          ))}
        </div>
      )}

      {all.length > 0 ? (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-slate-600 dark:text-slate-300">{t('measures.history', { count: all.length })}</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="py-2 text-start font-medium">{t('common.date')}</th>
                  <th className="py-2 text-start font-medium">{t('measures.questionnaire')}</th>
                  <th className="py-2 text-start font-medium">{t('measures.score')}</th>
                  <th className="py-2 text-start font-medium">{t('measures.severityLabel')}</th>
                  <th className="py-2 text-start font-medium">{t('measures.by')}</th>
                </tr>
              </thead>
              <tbody>
                {all.map((item) => (
                  <tr key={item.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-2 whitespace-nowrap">{formatDate(item.takenOn, i18n.language)}</td>
                    <td className="py-2">{t(`measures.${item.measure}.name`)}</td>
                    <td className="py-2 tabular-nums">
                      {item.score}
                      {item.safetyAnswer > 0 ? <span className="ms-2 text-xs font-medium text-rose-700 dark:text-rose-300">{t('measures.item9Positive')}</span> : null}
                    </td>
                    <td className="py-2"><SeverityBadge severity={item.severity} /></td>
                    <td className="py-2 text-slate-500">{item.source === 'patient' ? t('measures.source.patient') : item.recordedByName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ) : null}

      <Modal wide open={recording !== null} title={recording ? t(`measures.${recording}.title`) : ''} onClose={() => setRecording(null)}>
        {recording ? <RecordMeasureForm key={recording} patientId={patient.id} measure={recording} onDone={() => setRecording(null)} /> : null}
      </Modal>
      <Modal open={sending} title={t('measures.link.title')} onClose={() => setSending(false)}>
        {sending ? <SendMeasureLink patient={patient} clinicName={clinic.data?.name ?? ''} onDone={() => setSending(false)} /> : null}
      </Modal>
    </section>
  )
}
