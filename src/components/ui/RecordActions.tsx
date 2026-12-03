import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useDeleteItem } from '../../hooks/use-clinic.ts'
import { deleteErrorMessage } from '../../lib/api.ts'
import { Button } from './Button.tsx'
import { ConfirmDialog } from './ConfirmDialog.tsx'

type RecordActionsProps = {
  onEdit?: () => void
  onDelete?: () => void
}

export function RecordActions({ onEdit, onDelete }: RecordActionsProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  return (
    <div className="flex items-center gap-1">
      {onEdit ? (
        <Button variant="ghost" size="icon" className="h-8 w-8 text-teal-700 hover:bg-teal-50 dark:text-teal-200 dark:hover:bg-teal-950" aria-label={t('common.edit')} onClick={onEdit}>
          <Pencil className="h-4 w-4" />
        </Button>
      ) : null}
      {onDelete ? (
        <Button variant="ghost" size="icon" className="h-8 w-8 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950" aria-label={t('common.delete')} onClick={() => setOpen(true)}>
          <Trash2 className="h-4 w-4" />
        </Button>
      ) : null}
      {onDelete ? (
        <ConfirmDialog
          open={open}
          title={t('common.deleteTitle')}
          message={t('common.deleteMessage')}
          confirmLabel={t('common.delete')}
          cancelLabel={t('common.cancel')}
          onConfirm={() => {
            setOpen(false)
            onDelete()
          }}
          onCancel={() => setOpen(false)}
        />
      ) : null}
    </div>
  )
}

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
