import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { deleteErrorMessage } from '../lib/api.ts'
import { useDeleteItem } from './use-clinic.ts'

export function useRecordDelete(after?: () => void) {
  const { t } = useTranslation()
  const remove = useDeleteItem()

  return (path: string) => {
    remove.mutate(path, {
      onSuccess: () => {
        toast.success(t('common.deleted'))
        after?.()
      },
      onError: (error) => toast.error(deleteErrorMessage(error, t('common.deleteBlocked'), t('common.errorMessage'))),
    })
  }
}
