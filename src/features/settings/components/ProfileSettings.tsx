import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { authApi } from '../../../services/auth-api.ts'
import { useAuth } from '../../auth/use-auth.ts'
import { cn } from '../../../utils/cn.ts'
import { fieldError } from '../../../utils/forms.ts'

const profileSchema = z.object({
  name: z.string().trim().min(2, 'min'),
})

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'required'),
    newPassword: z.string().min(8, 'password'),
    confirmPassword: z.string(),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'passwordMismatch',
  })

type ProfileValues = z.infer<typeof profileSchema>
type PasswordValues = z.infer<typeof passwordSchema>

export function ProfileSettings() {
  const { t } = useTranslation()
  const { session, updateSession } = useAuth()
  const [passwordError, setPasswordError] = useState('')
  const profileForm = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: session?.name ?? '' },
  })
  const passwordForm = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  })

  async function saveProfile(values: ProfileValues) {
    try {
      await authApi.updateProfile(values.name)
      updateSession({ name: values.name })
      toast.success(t('settings.accountSaved'))
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('common.errorTitle')))
    }
  }

  async function savePassword(values: PasswordValues) {
    setPasswordError('')
    try {
      const token = await authApi.changePassword(values.currentPassword, values.newPassword)
      updateSession({ token })
      passwordForm.reset()
      toast.success(t('settings.passwordChanged'))
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status
      setPasswordError(status === 400 ? t('settings.wrongPassword') : getApiErrorMessage(error, t('common.errorTitle')))
    }
  }

  return (
    <section className={cn(cardClass, 'p-5')}>
      <h2 className="text-base font-semibold">{t('settings.account')}</h2>
      <form className="mt-4 space-y-4" onSubmit={profileForm.handleSubmit(saveProfile)} noValidate>
        <Input label={t('settings.yourName')} error={fieldError(t, profileForm.formState.errors.name?.message)} {...profileForm.register('name')} />
        <Input label={t('common.email')} type="email" value={session?.email ?? ''} readOnly disabled hint={t('settings.emailHint')} dir="ltr" />
        <Button type="submit" disabled={profileForm.formState.isSubmitting}>{t('common.save')}</Button>
      </form>

      <h3 className="mt-8 text-sm font-semibold">{t('settings.changePassword')}</h3>
      <form className="mt-4 space-y-4" onSubmit={passwordForm.handleSubmit(savePassword)} noValidate>
        <Input
          label={t('settings.currentPassword')}
          type="password"
          autoComplete="current-password"
          error={fieldError(t, passwordForm.formState.errors.currentPassword?.message)}
          {...passwordForm.register('currentPassword')}
        />
        <Input
          label={t('settings.newPassword')}
          type="password"
          autoComplete="new-password"
          error={fieldError(t, passwordForm.formState.errors.newPassword?.message)}
          {...passwordForm.register('newPassword')}
        />
        <Input
          label={t('settings.confirmPassword')}
          type="password"
          autoComplete="new-password"
          error={fieldError(t, passwordForm.formState.errors.confirmPassword?.message)}
          {...passwordForm.register('confirmPassword')}
        />
        {passwordError ? <p className="text-sm text-rose-600">{passwordError}</p> : null}
        <Button type="submit" disabled={passwordForm.formState.isSubmitting}>{t('settings.changePassword')}</Button>
      </form>
    </section>
  )
}
