import { ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { useSetRiskFlag } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { riskFlagLevels, type Patient, type RiskFlagLevel } from '../../../types/patient.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate } from '../../../utils/formatDate.ts'

const panelTones: Record<RiskFlagLevel, string> = {
  none: 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900',
  low: 'border-sky-200 bg-sky-50 dark:border-sky-900 dark:bg-sky-950/40',
  moderate: 'border-amber-300 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40',
  high: 'border-rose-300 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40',
}

type RiskFlagPanelProps = {
  patient: Patient
  /** The viewer is a clinician on the care team and may change the flag. */
  canEdit: boolean
}

export function RiskFlagPanel({ patient, canEdit }: RiskFlagPanelProps) {
  const { t, i18n } = useTranslation()
  const flag = patient.riskFlag
  const save = useSetRiskFlag()
  const [open, setOpen] = useState(false)
  const [level, setLevel] = useState<RiskFlagLevel>(flag.level)
  const [note, setNote] = useState(flag.note ?? '')

  if (flag.level === 'none' && !canEdit) {
    return null
  }

  const flagged = flag.level === 'moderate' || flag.level === 'high'
  const source = flag.source === 'note'
    ? t('patients.risk.fromNote', { date: formatDate(flag.sourceDate, i18n.language) })
    : flag.source === 'measure'
      ? t('patients.risk.fromMeasure', { date: formatDate(flag.sourceDate, i18n.language) })
      : flag.source === 'manual'
        ? t('patients.risk.setBy', { name: flag.updatedByName || t('patients.risk.aClinician'), date: formatDate(flag.sourceDate, i18n.language) })
        : t('patients.risk.notAssessed')

  function submit() {
    save.mutate(
      { patientId: patient.id, level, note: note.trim() },
      {
        onSuccess: () => {
          toast.success(t('patients.risk.saved'))
          setOpen(false)
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  return (
    <section role={flagged ? 'alert' : undefined} className={cn('rounded-2xl border p-4', panelTones[flag.level])}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex gap-3">
          <ShieldAlert
            className={cn(
              'mt-0.5 h-5 w-5 shrink-0',
              flag.level === 'high' ? 'text-rose-700' : flag.level === 'moderate' ? 'text-amber-700' : 'text-slate-500',
            )}
            aria-hidden
          />
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-50">
              {t('patients.risk.title')}: {t(`patients.risk.levels.${flag.level}`)}
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              {source}
              {flag.source === 'note' && flag.sourceRecordId ? (
                <>
                  {' · '}
                  <Link className="font-medium text-teal-700 hover:underline" to={`/app/records/${flag.sourceRecordId}`}>
                    {t('patients.risk.openNote')}
                  </Link>
                </>
              ) : null}
            </p>
            {flag.note ? <p dir="auto" className="mt-2 whitespace-pre-line text-sm text-slate-700 dark:text-slate-200">{flag.note}</p> : null}
            {flagged && flag.note === undefined ? (
              <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">{t('patients.risk.receptionHint')}</p>
            ) : null}
          </div>
        </div>
        {canEdit ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setLevel(flag.level)
              setNote(flag.note ?? '')
              setOpen(true)
            }}
          >
            {t('patients.risk.update')}
          </Button>
        ) : null}
      </div>
      <Modal open={open} title={t('patients.risk.update')} onClose={() => setOpen(false)}>
        <div className="space-y-4">
          <Select
            label={t('patients.risk.level')}
            value={level}
            onChange={(event) => setLevel(event.target.value as RiskFlagLevel)}
            options={riskFlagLevels.map((value) => ({ value, label: t(`patients.risk.levels.${value}`) }))}
          />
          <Textarea label={t('patients.risk.note')} placeholder={t('patients.risk.noteHint')} value={note} onChange={(event) => setNote(event.target.value)} />
          <p className="text-xs text-slate-500">{t('patients.risk.manualHint')}</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
            <Button disabled={save.isPending} onClick={submit}>{save.isPending ? t('common.saving') : t('common.save')}</Button>
          </div>
        </div>
      </Modal>
    </section>
  )
}
