import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useAddRecordAddendum } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { MedicalRecord } from '../../../types/record.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatTimestamp } from '../../../utils/formatDate.ts'

// Signed notes are never edited; corrections and later information are added
// below them as dated, attributed addenda.
export function RecordAddenda({ record }: { record: MedicalRecord }) {
  const { t, i18n } = useTranslation()
  const add = useAddRecordAddendum()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)

  if (record.status !== 'signed') {
    return null
  }

  function submit() {
    if (text.trim().length < 2) {
      return
    }
    add.mutate(
      { id: record.id, text: text.trim() },
      {
        onSuccess: () => {
          toast.success(t('records.addendumSaved'))
          setText('')
          setOpen(false)
        },
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  return (
    <section className={cn(cardClass, 'p-5')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t('records.addenda')}</h2>
        {record.permissions.canAddAddendum && !open ? (
          <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>{t('records.addAddendum')}</Button>
        ) : null}
      </div>
      {record.addenda.length === 0 && !open ? (
        <p className="mt-3 text-sm text-slate-500">{t('records.noAddenda')}</p>
      ) : null}
      {record.addenda.length > 0 ? (
        <ol className="mt-3 space-y-3">
          {record.addenda.map((item) => (
            <li key={item.id} className="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
              <p className="text-xs text-slate-500">
                {item.authorName} · {formatTimestamp(item.createdAt, i18n.language)}
              </p>
              <p dir="auto" className="mt-1 whitespace-pre-line text-slate-800 dark:text-slate-100">{item.text}</p>
            </li>
          ))}
        </ol>
      ) : null}
      {open ? (
        <div className="mt-3 space-y-3">
          <Textarea label={t('records.addendumText')} value={text} onChange={(event) => setText(event.target.value)} />
          <p className="text-xs text-slate-500">{t('records.addendumHint')}</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
            <Button disabled={add.isPending || text.trim().length < 2} onClick={submit}>
              {add.isPending ? t('common.saving') : t('records.addAddendum')}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  )
}
