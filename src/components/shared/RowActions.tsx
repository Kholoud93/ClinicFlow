import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../ui/Button.tsx'
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx'
import { getApiErrorMessage } from '../../lib/api.ts'
import { useDeleteItem, useMyClinicRole } from '../../hooks/use-clinic.ts'
import type { DeletableKind } from '../../services/clinic-api.ts'

// Who may delete each kind of entry; the API checks the same rules.
const deleteRoles: Record<DeletableKind, string[]> = {
  patients: ['owner', 'admin'],
  appointments: ['owner', 'admin', 'receptionist'],
  doctors: ['owner', 'admin'],
  specialties: ['owner', 'admin'],
  services: ['owner', 'admin'],
  staff: ['owner', 'admin'],
  packages: ['owner', 'admin'],
  invoices: ['owner', 'admin', 'accountant'],
  payments: ['owner', 'admin', 'accountant'],
  'medical-records': ['owner', 'admin', 'doctor', 'psychiatrist', 'therapist'],
}

function useCanDelete(kind: DeletableKind) {
  const role = useMyClinicRole()
  return role ? deleteRoles[kind].includes(role) : false
}

export function EditIconButton({ onClick, label }: { onClick: () => void; label?: string }) {
  const { t } = useTranslation()
  const text = label ?? t('common.edit')
  return (
    <Button variant="ghost" size="icon" onClick={onClick} aria-label={text} title={text}>
      <Pencil className="h-4 w-4" aria-hidden="true" />
    </Button>
  )
}

type DeleteIconButtonProps = {
  kind: DeletableKind
  id: string
  /** Shown in the confirmation, e.g. the patient's name. */
  name?: string
  onDeleted?: () => void
  /** Show as a labelled button instead of an icon (detail pages). */
  withLabel?: boolean
}

export function DeleteIconButton({ kind, id, name, onDeleted, withLabel }: DeleteIconButtonProps) {
  const { t } = useTranslation()
  const allowed = useCanDelete(kind)
  const remove = useDeleteItem()
  const [open, setOpen] = useState(false)
  if (!allowed) return null

  function confirm() {
    setOpen(false)
    remove.mutate(
      { kind, id },
      {
        onSuccess: () => {
          toast.success(t('deletes.done'))
          onDeleted?.()
        },
        onError: (error) => {
          const status = (error as { response?: { status?: number } }).response?.status
          if (status === 409) toast.error(t(`deletes.blocked.${kind}`))
          else if (status === 403) toast.error(t('deletes.forbidden'))
          else toast.error(getApiErrorMessage(error, t('deletes.failed')))
        },
      },
    )
  }

  const label = t('common.delete')
  return (
    <>
      {withLabel ? (
        <Button variant="danger" size="sm" onClick={() => setOpen(true)} disabled={remove.isPending}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {label}
        </Button>
      ) : (
        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-rose-600 transition hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
          onClick={() => setOpen(true)}
          disabled={remove.isPending}
          aria-label={label}
          title={label}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      <ConfirmDialog
        open={open}
        title={t('deletes.title')}
        message={name ? t('deletes.messageNamed', { name }) : t('deletes.message')}
        confirmLabel={label}
        cancelLabel={t('common.cancel')}
        onConfirm={confirm}
        onCancel={() => setOpen(false)}
      />
    </>
  )
}
