import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { useRecordMeasure } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { emptyAnswers, measureDefinitions, scoreAnswers, type MeasureId } from '../../../types/measure.types.ts'
import { todayIso } from '../../../utils/formatDate.ts'
import { MeasureQuestions } from './MeasureQuestions.tsx'
import { SeverityBadge } from './SeverityBadge.tsx'

/** A clinician fills in a questionnaire with the patient during a visit. */
export function RecordMeasureForm({ patientId, measure, onDone }: { patientId: string; measure: MeasureId; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useRecordMeasure()
  const [answers, setAnswers] = useState(() => emptyAnswers(measure))
  const [takenOn, setTakenOn] = useState(todayIso())
  const [notes, setNotes] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const complete = answers.every((value) => value >= 0)
  const { score, severity } = scoreAnswers(measure, answers)
  const safetyItem = measureDefinitions[measure].safetyItem
  const safetyPositive = safetyItem !== null && answers[safetyItem - 1] > 0

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setSubmitted(true)
    if (!complete || !takenOn) return
    save.mutate(
      { patientId, measure, answers, takenOn, notes },
      {
        onSuccess: () => {
          toast.success(t('measures.saved'))
          onDone()
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <div className="max-w-xs">
        <Input label={t('measures.takenOn')} type="date" max={todayIso()} value={takenOn} onChange={(event) => setTakenOn(event.target.value)} />
      </div>
      <MeasureQuestions measure={measure} answers={answers} onChange={setAnswers} showMissing={submitted} />
      {safetyPositive ? (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          {t('measures.safetyWhileRecording')}
        </p>
      ) : null}
      <Textarea label={t('measures.notes')} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-1 pt-3 dark:border-slate-700 dark:bg-slate-900">
        <p className="flex items-center gap-2 text-sm" aria-live="polite">
          <span className="text-slate-500">{t('measures.score')}</span>
          <span className="font-semibold">{complete ? `${score} / ${measureDefinitions[measure].maxScore}` : t('measures.answered', { count: answers.filter((value) => value >= 0).length, total: answers.length })}</span>
          {complete ? <SeverityBadge severity={severity} /> : null}
        </p>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
          <Button type="submit" disabled={save.isPending}>{t('common.save')}</Button>
        </div>
      </div>
      {submitted && !complete ? <p className="text-xs text-rose-600">{t('measures.answerAll')}</p> : null}
    </form>
  )
}
