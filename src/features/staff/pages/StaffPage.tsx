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
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useCurrentClinic, useSaveStaff, useStaff } from '../../../hooks/use-clinic.ts'
import { staffRolesFor } from '../../../types/clinic-type.ts'
import type { StaffFormValues, StaffMember } from '../../../types/staff.types.ts'
import { fieldError } from '../../../utils/forms.ts'
import { apiErrorText, getApiErrorMessage } from '../../../lib/api.ts'
import { fullName } from '../../../utils/people.ts'
import { useAuth } from '../../auth/use-auth.ts'
import { RolePermissionsEditor } from '../components/RolePermissionsEditor.tsx'
import { matchesSearch } from '../../../utils/search-text.ts'

const schema = z.object({
  firstName: z.string().trim().min(2, 'min'),
  lastName: z.string().trim().min(2, 'min'),
  email: z.string().trim().email('email'),
  phone: z.string().trim().min(8, 'phone'),
  role: z.enum(['clinic-admin', 'doctor', 'psychiatrist', 'therapist', 'receptionist', 'accountant']),
  status: z.enum(['active', 'invited']),
  password: z.string().optional(),
})

export function StaffForm({ member, onDone }: { member?: StaffMember; onDone: () => void }) {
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
      { values, id: member?.id, owner: member?.isOwner },
      {
        onSuccess: (saved) => {
          if (!member && saved.awaitingAcceptance) toast.info(t('staff.invitedExisting'), { duration: 10_000 })
          else toast.success(member ? t('staff.saved') : t('staff.created'), { duration: member ? 4000 : 10_000 })
          onDone()
        },
        onError: (error) => {
          if (/temporary password/i.test(apiErrorText(error))) {
            form.setError('password', { message: 'staffPassword' })
            return
          }
          toast.error(getApiErrorMessage(error, t('common.errorMessage')))
        },
      },
    )
  }

  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <Input label={t('patients.firstName')} error={fieldError(t, form.formState.errors.firstName?.message)} required {...form.register('firstName')} />
      <Input label={t('patients.lastName')} error={fieldError(t, form.formState.errors.lastName?.message)} required {...form.register('lastName')} />
      <Input label={t('common.email')} type="email" error={fieldError(t, form.formState.errors.email?.message)} required {...form.register('email')} />
      <Input label={t('common.phone')} error={fieldError(t, form.formState.errors.phone?.message)} required {...form.register('phone')} />
      {member?.isOwner ? null : (
        <>
          <Select label={t('common.role')} options={roles.map((role) => ({ value: role, label: t(`roles.${role}.name`) }))} required {...form.register('role')} />
          <Select label={t('common.status')} options={[{ value: 'active', label: t('status.active') }, { value: 'invited', label: t('status.invited') }]} {...form.register('status')} />
        </>
      )}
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
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<StaffMember | null>(null)
  const [creating, setCreating] = useState(false)
  const remove = useRecordDelete()
  const me = useAuth().session?.email?.toLowerCase()
  // Your own account can't be removed (the server refuses it), so no delete button on it.
  const roleName = (member: StaffMember) => (member.isOwner ? t('roles.owner.name') : t(`roles.${member.role}.name`))
  const onDelete = (member: StaffMember) => (member.email.toLowerCase() === me ? undefined : () => remove(`/staff/${member.id}`))
  const filtered = (query.data ?? []).filter((member) => matchesSearch(`${fullName(member)} ${member.email}`, search))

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
                  <Td>{roleName(member)}</Td>
                  <Td>{member.email}</Td>
                  <Td><StatusBadge status={member.status} />{member.awaitingAcceptance ? <p className="mt-1 text-xs text-slate-500">{t('staff.awaitingAcceptance')}</p> : null}</Td>
                  <Td><RecordActions onEdit={() => setEditing(member)} onDelete={onDelete(member)} /></Td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <MobileCards>
            {filtered.map((member) => (
              <RecordCard key={member.id} title={fullName(member)} meta={<div className="flex flex-wrap gap-2"><StatusBadge status={member.status} /><span>{roleName(member)}</span>{member.awaitingAcceptance ? <span className="text-xs text-slate-500">{t('staff.awaitingAcceptance')}</span> : null}</div>} action={<RecordActions onEdit={() => setEditing(member)} onDelete={onDelete(member)} />} />
            ))}
          </MobileCards>
        </>
      )}
      <RolePermissionsEditor />
      <Modal open={creating || Boolean(editing)} title={editing ? t('staff.edit') : t('staff.add')} onClose={() => { setCreating(false); setEditing(null) }}>
        {creating || editing ? <StaffForm key={editing?.id ?? 'new'} member={editing ?? undefined} onDone={() => { setCreating(false); setEditing(null) }} /> : null}
      </Modal>
    </QueryState>
  )
}
