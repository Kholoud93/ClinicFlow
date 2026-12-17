import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { deleteErrorMessage } from '../lib/api.ts'
import { useDeleteItem } from './use-clinic.ts'

export function useRecordDelete(after?: () => void, deactivatedMessage?: string, stoppedMessage?: (count: number) => string) {
  const { t } = useTranslation()
  const remove = useDeleteItem()

  return (path: string) => {
    remove.mutate(path, {
      onSuccess: (result) => {
        if (result?.doctorsStopped && stoppedMessage) toast.warning(stoppedMessage(result.doctorsStopped))
        else toast.success(result?.deactivated && deactivatedMessage ? deactivatedMessage : t('common.deleted'))
        after?.()
      },
      onError: (error) => toast.error(deleteErrorMessage(error, t('common.deleteBlocked'), t('common.errorMessage'))),
    })
  }
}
