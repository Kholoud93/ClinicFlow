import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Input } from '../../../../components/ui/Input.tsx'
import { Modal } from '../../../../components/ui/Modal.tsx'
import { Select } from '../../../../components/ui/Select.tsx'
import { Textarea } from '../../../../components/ui/Textarea.tsx'
import { useSaveToolEntry, useToolEntries } from '../../../../hooks/use-specialty-tools.ts'
import { getApiErrorMessage } from '../../../../lib/api.ts'
import { nutritionGoals, type NutritionVisit, type ToolEntry } from '../../../../types/specialty-tools.types.ts'
import { formatDate, todayIso } from '../../../../utils/formatDate.ts'
import { DateInput, EmptyNote, EntryActions, FormFooter, Stat, ToolSection } from './shared.tsx'
import { toNumber, toText } from './entry-utils.ts'
import { MetricTabs, TrendChart } from './TrendChart.tsx'

const blank = (options: { value: string; label: string }[]) => [{ value: '', label: '—' }, ...options]

function VisitForm({ patientId, entry, last, onDone }: { patientId: string; entry?: ToolEntry<NutritionVisit>; last?: NutritionVisit; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveToolEntry()
  const [takenOn, setTakenOn] = useState(entry?.takenOn ?? todayIso())
  const [goal, setGoal] = useState(entry?.data.goal ?? last?.goal ?? '')
  const [calories, setCalories] = useState(toText(entry?.data.calories))
  const [protein, setProtein] = useState(toText(entry?.data.proteinG))
  const [fat, setFat] = useState(toText(entry?.data.fatPercent))
  const [meals, setMeals] = useState(entry?.data.meals ?? last?.meals ?? '')
  const [notes, setNotes] = useState(entry?.data.notes ?? '')
  const empty = !goal && toNumber(calories) == null && toNumber(protein) == null && toNumber(fat) == null && !meals.trim() && !notes.trim()

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const data = { goal, calories: toNumber(calories), proteinG: toNumber(protein), fatPercent: toNumber(fat), meals, notes }
    save.mutate(
      { id: entry?.id, tool: 'nutrition', kind: 'visit', patientId, takenOn, data },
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
      <Select label={t('tools.nutrition.goal')} options={blank(nutritionGoals.map((value) => ({ value, label: t(`tools.nutrition.goalOpt.${value}`) })))} value={goal} onChange={(event) => setGoal(event.target.value as NutritionVisit['goal'])} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Input label={`${t('tools.nutrition.calories')} (kcal)`} type="number" step="1" min={400} max={6000} value={calories} onChange={(event) => setCalories(event.target.value)} />
        <Input label={`${t('tools.nutrition.proteinG')} (g)`} type="number" step="1" min={0} max={400} value={protein} onChange={(event) => setProtein(event.target.value)} />
        <Input label={`${t('tools.nutrition.fatPercent')} (%)`} type="number" step="0.1" min={3} max={70} value={fat} onChange={(event) => setFat(event.target.value)} />
      </div>
      <Textarea label={t('tools.nutrition.meals')} placeholder={t('tools.nutrition.mealsHint')} rows={3} maxLength={2000} value={meals} onChange={(event) => setMeals(event.target.value)} />
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <FormFooter pending={save.isPending} disabled={empty} />
    </form>
  )
}

export function NutritionCard({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation()
  const query = useToolEntries<NutritionVisit>('nutrition', patientId)
  const [editing, setEditing] = useState<ToolEntry<NutritionVisit> | 'new' | null>(null)
  const [metric, setMetric] = useState<'calories' | 'fatPercent'>('calories')
  const entries = query.data ?? []
  const lang = i18n.language
  const charted = (['calories', 'fatPercent'] as const).filter((key) => entries.some((entry) => entry.data[key] != null))
  const shown = charted.includes(metric) ? metric : charted[0]
  const lastCalories = entries.findLast((entry) => entry.data.calories != null)?.data.calories
  const lastProtein = entries.findLast((entry) => entry.data.proteinG != null)?.data.proteinG
  const lastFat = entries.findLast((entry) => entry.data.fatPercent != null)?.data.fatPercent

  return (
    <ToolSection title={t('tools.nutrition.title')} hint={t('tools.nutrition.hint')} addLabel={t('tools.nutrition.add')} onAdd={() => setEditing('new')}>
      {query.isError ? <p className="text-sm text-red-600">{t('common.errorMessage')}</p> : null}
      {entries.length ? (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label={t('tools.nutrition.visits')} value={entries.length} />
            <Stat label={t('tools.nutrition.caloriesNow')} value={lastCalories} unit="kcal" />
            <Stat label={t('tools.nutrition.proteinNow')} value={lastProtein} unit="g" />
            <Stat label={t('tools.nutrition.fatNow')} value={lastFat} unit="%" tone={lastFat != null && lastFat >= 32 ? 'high' : undefined} />
          </dl>
          {shown ? (
            <div className="space-y-3">
              <MetricTabs options={charted.map((value) => ({ value, label: t(`tools.nutrition.${value}`) }))} value={shown} onChange={setMetric} />
              <TrendChart
                points={entries.filter((entry) => entry.data[shown] != null).map((entry) => ({ id: entry.id, date: entry.takenOn, value: entry.data[shown] as number }))}
                unit={shown === 'calories' ? 'kcal' : '%'}
                label={t('tools.chartLabel', { metric: t(`tools.nutrition.${shown}`) })}
                high={shown === 'fatPercent' ? { value: 32, from: true } : undefined}
                empty={t('tools.noData')}
              />
            </div>
          ) : null}
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {[...entries].reverse().map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-3 py-2">
                <div>
                  <p className="font-medium">
                    {formatDate(entry.takenOn, lang)}
                    {entry.data.goal ? <span className="font-normal text-slate-600 dark:text-slate-300"> · {t(`tools.nutrition.goalOpt.${entry.data.goal}`)}</span> : null}
                    {entry.data.calories != null ? <span className="font-normal text-slate-600 dark:text-slate-300"> · {entry.data.calories} kcal</span> : null}
                    {entry.data.proteinG != null ? <span className="font-normal text-slate-600 dark:text-slate-300"> · {entry.data.proteinG} g</span> : null}
                    {entry.data.fatPercent != null ? <span className="font-normal text-slate-600 dark:text-slate-300"> · {entry.data.fatPercent}%</span> : null}
                  </p>
                  {entry.data.meals ? <p className="mt-0.5 whitespace-pre-line text-slate-600 dark:text-slate-300">{entry.data.meals}</p> : null}
                  {entry.data.notes ? <p className="text-xs text-slate-500">{entry.data.notes}</p> : null}
                </div>
                <EntryActions id={entry.id} onEdit={() => setEditing(entry)} confirmText={t('tools.deleteConfirm')} />
              </li>
            ))}
          </ul>
        </>
      ) : query.isSuccess ? <EmptyNote>{t('tools.nutrition.empty')}</EmptyNote> : null}
      <Modal wide open={editing !== null} title={t(editing === 'new' ? 'tools.nutrition.add' : 'tools.nutrition.edit')} onClose={() => setEditing(null)}>
        {editing ? <VisitForm patientId={patientId} entry={editing === 'new' ? undefined : editing} last={entries.at(-1)?.data} onDone={() => setEditing(null)} /> : null}
      </Modal>
    </ToolSection>
  )
}
