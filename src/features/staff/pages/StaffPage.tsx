import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { SearchInput } from '../../../components/common/SearchInput.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { StatusBadge } from '../../../components/shared/StatusBadge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useCurrentClinic, useSaveStaff, useStaff } from '../../../hooks/use-clinic.ts'
import { staffRolesFor } from '../../../types/clinic-type.ts'
import type { StaffFormValues, StaffMember } from '../../../types/staff.types.ts'
import { cn } from '../../../utils/cn.ts'
import { fieldError } from '../../../utils/forms.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { fullName } from '../../../utils/people.ts'
import { permissionKeys, rolePermissions } from '../permissions.ts'
import { DeleteIconButton, EditIconButton } from '../../../components/shared/RowActions.tsx'

const schema = z.object({
  firstName: z.string().trim().min(2, 'min'),
  lastName: z.string().trim().min(2, 'min'),
  email: z.string().trim().email('email'),
  phone: z.string().trim().min(8, 'phone'),
  role: z.enum(['clinic-admin', 'doctor', 'psychiatrist', 'therapist', 'receptionist', 'accountant']),
  status: z.enum(['active', 'invited']),
  password: z.string().optional(),
})

function StaffForm({ member, onDone }: { member?: StaffMember; onDone: () => void }) {
  const { t } = useTranslation()
  const save = useSaveStaff()
  const clinic = useCurrentClinic()
  const roles = staffRolesFor(clinic.data?.type)
  const form = useForm<StaffFormValues>({
    resolver: zodResolver(schema),
    defaultValues: member ?? {
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      role: 'receptionist',
      status: 'active',
      password: '',
    },
  })

  function onSubmit(values: StaffFormValues) {
    if (!member && values.password && values.password.length < 10) {
      form.setError('password', { message: 'staffPassword' })
      return
    }
    save.mutate(
      { values, id: member?.id },
      {
        onSuccess: () => {
          toast.success(member ? t('staff.saved') : t('staff.created'), { duration: member ? 4000 : 10_000 })
          onDone()
        },
        onError: (error) => {
          const message = getApiErrorMessage(error, t('common.errorMessage'))
          if (/temporary password/i.test(message)) {
            form.setError('password', { message: 'staffPassword' })
            return
          }
          toast.error(message)
        },
      },
    )
  }

  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <Input label={t('patients.firstName')} error={fieldError(t, form.formState.errors.firstName?.message)} {...form.register('firstName')} />
      <Input label={t('patients.lastName')} error={fieldError(t, form.formState.errors.lastName?.message)} {...form.register('lastName')} />
      <Input label={t('common.email')} type="email" error={fieldError(t, form.formState.errors.email?.message)} {...form.register('email')} />
      <Input label={t('common.phone')} error={fieldError(t, form.formState.errors.phone?.message)} {...form.register('phone')} />
      <Select label={t('common.role')} options={roles.map((role) => ({ value: role, label: t(`roles.${role}.name`) }))} {...form.register('role')} />
      <Select label={t('common.status')} options={[{ value: 'active', label: t('status.active') }, { value: 'invited', label: t('status.invited') }]} {...form.register('status')} />
      {member ? null : (
        <div className="sm:col-span-2">
          <Input
            label={t('staff.tempPassword')}
            type="password"
            autoComplete="new-password"
            hint={t('staff.tempPasswordHint')}
            error={fieldError(t, form.formState.errors.password?.message)}
            {...form.register('password')}
          />
        </div>
      )}
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={save.isPending}>{t('common.save')}</Button>
      </div>
    </form>
  )
}

export function StaffPage() {
  const { t } = useTranslation()
  const query = useStaff()
  const clinic = useCurrentClinic()
  const roles = staffRolesFor(clinic.data?.type)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<StaffMember | null>(null)
  const [creating, setCreating] = useState(false)
  const filtered = (query.data ?? []).filter((member) => `${fullName(member)} ${member.email}`.toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => void query.refetch()}>
      <PageHeader title={t('staff.title')} description={t('staff.description')} actions={<Button onClick={() => setCreating(true)}>{t('staff.add')}</Button>} />
      <div className="mb-4 max-w-md"><SearchInput label={t('staff.search')} value={search} onChange={setSearch} /></div>
      {filtered.length === 0 ? <EmptyState title={t('common.emptyTitle')} description={t('staff.empty')} /> : (
        <>
          <DataTable>
            <THead><tr><Th>{t('common.name')}</Th><Th>{t('common.role')}</Th><Th>{t('common.email')}</Th><Th>{t('common.status')}</Th><Th>{t('common.actions')}</Th></tr></THead>
            <tbody>
              {filtered.map((member) => (
                <tr key={member.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <Td className="font-medium">{fullName(member)}</Td>
                  <Td>{t(`roles.${member.role}.name`)}</Td>
                  <Td>{member.email}</Td>
                  <Td><StatusBadge status={member.status} /></Td>
                  <Td><div className="flex items-center gap-1"><EditIconButton onClick={() => setEditing(member)} />{String(member.role) === 'owner' ? null : <DeleteIconButton kind="staff" id={member.id} name={fullName(member)} />}</div></Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <MobileCards>
            {filtered.map((member) => (
              <RecordCard key={member.id} title={fullName(member)} meta={<p>{t(`roles.${member.role}.name`)}</p>} action={<div className="flex items-center gap-1"><StatusBadge status={member.status} /><EditIconButton onClick={() => setEditing(member)} />{String(member.role) === 'owner' ? null : <DeleteIconButton kind="staff" id={member.id} name={fullName(member)} />}</div>} />
            ))}
          </MobileCards>
        </>
      )}
      <section className={cn(cardClass, 'mt-6 p-5')}>
        <h2 className="text-base font-semibold">{t('staff.roleInfo')}</h2>
        <p className="mt-1 text-sm text-slate-500">{t('staff.roleInfoDescription')}</p>
        <div className="mt-4 space-y-4">
          {roles.map((role) => (
            <article key={role} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <h3 className="font-medium">{t(`roles.${role}.name`)}</h3>
              <p className="mt-1 text-sm text-slate-500">{t(`roles.${role}.description`)}</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {permissionKeys.map((key) => (
                  <p key={key} className="flex items-center justify-between gap-3 text-sm">
                    <span>{t(`permissions.${key}`)}</span>
                    <span className="font-medium">{t(`permissions.${rolePermissions[role][key]}`)}</span>
                  </p>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>
      <Modal open={creating || Boolean(editing)} title={editing ? t('staff.edit') : t('staff.add')} onClose={() => { setCreating(false); setEditing(null) }}>
        {creating || editing ? <StaffForm key={editing?.id ?? 'new'} member={editing ?? undefined} onDone={() => { setCreating(false); setEditing(null) }} /> : null}
      </Modal>
    </QueryState>
  )
}
