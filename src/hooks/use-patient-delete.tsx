import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../components/ui/Button.tsx'
import { Modal } from '../components/ui/Modal.tsx'
import { deleteErrorMessage } from '../lib/api.ts'
import { useDeleteItem, useMyClinicRole } from './use-clinic.ts'

/**
 * Deletes a patient file. When the file has history, the clinic owner or an
 * admin then picks: delete it with everything recorded for it, or take it off
 * the lists and keep its history.
 */
export function usePatientDelete(after?: () => void) {
  const { t } = useTranslation()
  const remove = useDeleteItem()
  const role = useMyClinicRole()
  const canChoose = role === 'owner' || role === 'admin'
  const [choosing, setChoosing] = useState<string | null>(null)

  const run = (id: string, mode?: 'all' | 'archive') => {
    remove.mutate(mode ? `/patients/${id}?mode=${mode}` : `/patients/${id}`, {
      onSuccess: (result) => {
        setChoosing(null)
        toast.success(mode === 'archive' || result?.archived ? t('patients.deleteChoice.archived') : mode === 'all' ? t('patients.deleteChoice.allDeleted') : t('common.deleted'))
        after?.()
      },
      onError: (error) => {
        const status = (error as { response?: { status?: number } }).response?.status
        if (!mode && status === 409 && canChoose) {
          setChoosing(id)
          return
        }
        toast.error(deleteErrorMessage(error, t('common.deleteBlocked'), t('common.errorMessage')))
      },
    })
  }

  const dialog = (
    <Modal open={Boolean(choosing)} title={t('patients.deleteChoice.title')} onClose={() => setChoosing(null)}>
      <div className="space-y-3">
        <p className="text-sm text-slate-700 dark:text-slate-200">{t('patients.deleteChoice.warning')}</p>
        <Button variant="danger" className="w-full" disabled={remove.isPending} onClick={() => choosing && run(choosing, 'all')}>
          {t('patients.deleteChoice.all')}
        </Button>
        <Button variant="secondary" className="w-full" disabled={remove.isPending} onClick={() => choosing && run(choosing, 'archive')}>
          {t('patients.deleteChoice.archive')}
        </Button>
        <Button variant="ghost" className="w-full" onClick={() => setChoosing(null)}>{t('common.cancel')}</Button>
      </div>
    </Modal>
  )

  return { remove: (id: string) => run(id), dialog }
}
