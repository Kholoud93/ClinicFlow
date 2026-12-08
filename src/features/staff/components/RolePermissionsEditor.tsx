import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge } from '../../../components/ui/Badge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useMyClinicRole, useRolePermissions, useSaveRolePermissions } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import type { RolePermissionRow } from '../../../types/staff.types.ts'
import { cn } from '../../../utils/cn.ts'

/** Permission groups, in the order they are shown. Keys match the server's list. */
const GROUPS: Array<{ key: string; items: string[] }> = [
  { key: 'patients', items: ['patients.view', 'patients.edit', 'patients.delete', 'patients.import'] },
  { key: 'appointments', items: ['appointments.view', 'appointments.edit', 'appointments.delete'] },
  { key: 'billing', items: ['billing.view', 'billing.edit', 'billing.refund'] },
  { key: 'management', items: ['finance.view', 'finance.edit', 'catalog.edit', 'settings.edit', 'audit.view'] },
]

/** An edit right needs the matching view right; the server applies the same rule. */
const REQUIRES: Record<string, string> = {
  'patients.edit': 'patients.view',
  'patients.delete': 'patients.view',
  'patients.import': 'patients.view',
  'appointments.edit': 'appointments.view',
  'appointments.delete': 'appointments.view',
  'billing.edit': 'billing.view',
  'billing.refund': 'billing.view',
  'finance.edit': 'finance.view',
}

const label = (permission: string) => `permissions.items.${permission.replace('.', '_')}`
const roleLabel = (role: string) => `roles.${role === 'admin' ? 'clinic-admin' : role}.name`

function toggle(list: string[], permission: string, on: boolean) {
  const next = new Set(list)
  if (on) {
    next.add(permission)
    if (REQUIRES[permission]) next.add(REQUIRES[permission])
  } else {
    next.delete(permission)
    // Turning off "see" also turns off what depends on it.
    for (const [item, needs] of Object.entries(REQUIRES)) {
      if (needs === permission) next.delete(item)
    }
  }
  return [...next]
}

const same = (a: string[], b: string[]) => a.length === b.length && a.every((item) => b.includes(item))

function RoleCard({ row, locked }: { row: RolePermissionRow; locked: boolean }) {
  const { t } = useTranslation()
  const save = useSaveRolePermissions()
  const [draft, setDraft] = useState(row.permissions)
  const changed = !same(draft, row.permissions)

  function submit(permissions: string[] | null) {
    save.mutate(
      { role: row.role, permissions },
      {
        onSuccess: () => toast.success(t('permissions.saved')),
        onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
      },
    )
  }

  return (
    <article className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="font-medium">{t(roleLabel(row.role))}</h3>
          {row.custom ? <Badge tone="info">{t('permissions.customized')}</Badge> : null}
        </div>
        {locked ? <span className="text-xs text-slate-500">{t('permissions.ownerOnly')}</span> : null}
      </div>
      <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {GROUPS.map((group) => (
          <fieldset key={group.key} disabled={locked || save.isPending}>
            <legend className="mb-1 text-xs font-semibold text-slate-500">{t(`permissions.groups.${group.key}`)}</legend>
            {group.items.map((permission) => (
              <label key={permission} className="flex items-center gap-2 py-0.5 text-sm">
                <input
                  type="checkbox"
                  checked={draft.includes(permission)}
                  onChange={(event) => setDraft(toggle(draft, permission, event.target.checked))}
                />
                {t(label(permission))}
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      {!locked ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" disabled={!changed || save.isPending} onClick={() => submit(draft)}>{t('common.save')}</Button>
          {changed ? <Button type="button" variant="secondary" onClick={() => setDraft(row.permissions)}>{t('common.cancel')}</Button> : null}
          {row.custom ? (
            <Button type="button" variant="ghost" disabled={save.isPending} onClick={() => submit(null)}>
              {t('permissions.reset')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}

/** Lets owners and admins choose what each role may do. */
export function RolePermissionsEditor() {
  const { t } = useTranslation()
  const myRole = useMyClinicRole()
  const canEdit = myRole === 'owner' || myRole === 'admin'
  const table = useRolePermissions(canEdit)

  if (!canEdit) return null

  return (
    <section className={cn(cardClass, 'mt-6 p-5')}>
      <h2 className="text-base font-semibold">{t('permissions.title')}</h2>
      <p className="mt-1 text-sm text-slate-500">{t('permissions.description')}</p>
      <p className="mt-1 text-xs text-slate-500">{t('permissions.fixed')}</p>
      <div className="mt-4 space-y-4">
        {table.data?.roles.map((row) => (
          // Keyed by the saved list so the card resets after a save or reset.
          <RoleCard key={`${row.role}-${row.permissions.join()}`} row={row} locked={row.role === 'admin' && myRole !== 'owner'} />
        ))}
      </div>
    </section>
  )
}
