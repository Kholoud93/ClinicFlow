import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button.tsx'
import { ConfirmDialog } from './ConfirmDialog.tsx'

type RecordActionsProps = {
  onEdit?: () => void
  onDelete?: () => void
  /** What the delete takes with it, when more than the row itself. */
  deleteMessage?: string
}

export function RecordActions({ onEdit, onDelete, deleteMessage }: RecordActionsProps) {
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
          message={deleteMessage ?? t('common.deleteMessage')}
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
