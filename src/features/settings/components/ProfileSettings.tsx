import { zodResolver } from '@hookform/resolvers/zod'
import { Camera, LogOut, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '../../../components/ui/Button.tsx'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { enablePush, pushSubscription } from '../../../lib/pwa.ts'
import { authApi } from '../../../services/auth-api.ts'
import { useAuth } from '../../auth/use-auth.ts'
import { cn } from '../../../utils/cn.ts'
import { fieldError } from '../../../utils/forms.ts'
import { imageDataUrl } from '../../../utils/image.ts'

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
  const { t, i18n } = useTranslation()
  const { session, updateSession, logoutLocally } = useAuth()
  const [passwordError, setPasswordError] = useState('')
  const [confirmEndAll, setConfirmEndAll] = useState(false)
  const [endingAll, setEndingAll] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const photoInput = useRef<HTMLInputElement>(null)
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

  async function choosePhoto(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error(t('settings.photoNotImage'))
      return
    }
    setPhotoBusy(true)
    try {
      const photo = await authApi.saveProfilePhoto(await imageDataUrl(file, 400))
      updateSession({ photo })
      toast.success(t('settings.photoSaved'))
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('common.errorTitle')))
    } finally {
      setPhotoBusy(false)
      if (photoInput.current) photoInput.current.value = ''
    }
  }

  async function removePhoto() {
    setPhotoBusy(true)
    try {
      await authApi.removeProfilePhoto()
      updateSession({ photo: '' })
      toast.success(t('settings.photoRemoved'))
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('common.errorTitle')))
    } finally {
      setPhotoBusy(false)
    }
  }

  async function savePassword(values: PasswordValues) {
    setPasswordError('')
    try {
      const token = await authApi.changePassword(values.currentPassword, values.newPassword)
      updateSession({ token })
      // The server dropped every device's notices with the other sign-ins; this one keeps them.
      if (await pushSubscription()) void enablePush(i18n.language).catch(() => undefined)
      passwordForm.reset()
      toast.success(t('settings.passwordChanged'))
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status
      setPasswordError(status === 400 ? t('settings.wrongPassword') : getApiErrorMessage(error, t('common.errorTitle')))
    }
  }

  async function logoutEverywhere() {
    setConfirmEndAll(false)
    setEndingAll(true)
    try {
      await authApi.logoutEverywhere()
      logoutLocally()
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('common.errorTitle')))
      setEndingAll(false)
    }
  }

  return (
    <section className={cn(cardClass, 'p-5')}>
      <h2 className="text-base font-semibold">{t('settings.account')}</h2>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        {session?.photo ? (
          <img src={session.photo} alt="" className="h-20 w-20 rounded-full object-cover ring-2 ring-teal-500/40" />
        ) : (
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-sky-600 text-2xl font-semibold text-white">
            {session?.name.slice(0, 1)}
          </span>
        )}
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={photoBusy} onClick={() => photoInput.current?.click()}>
              <Camera className="h-4 w-4" aria-hidden />
              {session?.photo ? t('settings.changePhoto') : t('settings.addPhoto')}
            </Button>
            {session?.photo ? (
              <Button variant="ghost" disabled={photoBusy} onClick={() => void removePhoto()}>
                <Trash2 className="h-4 w-4" aria-hidden />
                {t('settings.removePhoto')}
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-slate-500">{t('settings.photoHint')}</p>
          <input ref={photoInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => void choosePhoto(event.target.files?.[0])} />
        </div>
      </div>
      <form className="mt-4 space-y-4" onSubmit={profileForm.handleSubmit(saveProfile)} noValidate>
        <Input label={t('settings.yourName')} error={fieldError(t, profileForm.formState.errors.name?.message)} required {...profileForm.register('name')} />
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

      <Button variant="secondary" className="mt-8" disabled={endingAll} onClick={() => setConfirmEndAll(true)}>
        <LogOut className="h-4 w-4" aria-hidden />
        {t('settings.logoutEverywhere')}
      </Button>
      <ConfirmDialog
        open={confirmEndAll}
        title={t('settings.logoutEverywhere')}
        message={t('settings.logoutEverywhereMessage')}
        confirmLabel={t('settings.logoutEverywhere')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setConfirmEndAll(false)}
        onConfirm={() => void logoutEverywhere()}
      />
    </section>
  )
}
