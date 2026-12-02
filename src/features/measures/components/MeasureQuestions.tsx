import { useTranslation } from 'react-i18next'
import { measureDefinitions, type MeasureId } from '../../../types/measure.types.ts'
import { cn } from '../../../utils/cn.ts'

const options = [0, 1, 2, 3]

/** The questionnaire items with their four answers. -1 means not answered yet. */
export function MeasureQuestions({
  measure,
  answers,
  onChange,
  showMissing = false,
}: {
  measure: MeasureId
  answers: number[]
  onChange: (answers: number[]) => void
  showMissing?: boolean
}) {
  const { t } = useTranslation()
  const items = Array.from({ length: measureDefinitions[measure].items }, (_, index) => index)

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{t(`measures.${measure}.stem`)}</p>
      <ol className="space-y-3">
        {items.map((index) => {
          const missing = showMissing && answers[index] < 0
          return (
            <li key={index}>
              <fieldset
                className={cn(
                  'rounded-xl border p-3',
                  missing ? 'border-rose-300 bg-rose-50/60 dark:border-rose-800 dark:bg-rose-950/30' : 'border-slate-200 dark:border-slate-700',
                )}
              >
                <legend className="sr-only">{t(`measures.${measure}.items.${index + 1}`)}</legend>
                <p aria-hidden="true" className="text-sm text-slate-800 dark:text-slate-100">
                  <span className="me-1 text-slate-500">{index + 1}.</span>
                  {t(`measures.${measure}.items.${index + 1}`)}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {options.map((value) => {
                    const checked = answers[index] === value
                    return (
                      <label
                        key={value}
                        className={cn(
                          'flex cursor-pointer items-center justify-center rounded-lg border px-2 py-2 text-center text-xs font-medium leading-tight transition-colors focus-within:ring-2 focus-within:ring-teal-600',
                          checked
                            ? 'border-teal-700 bg-teal-700 text-white'
                            : 'border-slate-300 text-slate-700 hover:border-teal-600 dark:border-slate-600 dark:text-slate-200',
                        )}
                      >
                        <input
                          type="radio"
                          className="sr-only"
                          name={`${measure}-${index}`}
                          value={value}
                          checked={checked}
                          onChange={() => onChange(answers.map((item, position) => (position === index ? value : item)))}
                        />
                        {t(`measures.options.${value}`)}
                      </label>
                    )
                  })}
                </div>
              </fieldset>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
