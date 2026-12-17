import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { cn } from '../../../utils/cn.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { authApi } from '../../../services/auth-api.ts'
import { fieldError } from '../../../utils/forms.ts'

const schema = z
  .object({
    password: z.string().min(8, 'password'),
    confirmPassword: z.string().min(8, 'password'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'passwordMismatch',
  })

type ResetValues = z.infer<typeof schema>

export function ResetPasswordPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const validLink = /^[a-f\d]{64}$/i.test(token)
  const [error, setError] = useState('')
  const form = useForm<ResetValues>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirmPassword: '' },
  })

  async function onSubmit(values: ResetValues) {
    setError('')
    try {
      await authApi.resetPassword(token, values.password)
      toast.success(t('auth.resetDone'))
      navigate('/login', { replace: true })
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, t('auth.resetLinkInvalid')))
    }
  }

  return (
    <div className={cn(cardClass, 'login-card p-6 sm:p-8')}>
      <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">{t('auth.resetTitle')}</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t('auth.resetDescription')}</p>
      {validLink ? (
        <form className="mt-6 space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <Input
            label={t('auth.newPassword')}
            type="password"
            autoComplete="new-password"
            error={fieldError(t, form.formState.errors.password?.message)}
            required {...form.register('password')}
          />
          <Input
            label={t('auth.confirmPassword')}
            type="password"
            autoComplete="new-password"
            error={fieldError(t, form.formState.errors.confirmPassword?.message)}
            required {...form.register('confirmPassword')}
          />
          {error ? (
            <p className="text-sm text-rose-600">
              {error}{' '}
              <Link to="/forgot-password" className="font-medium underline">{t('auth.requestNewLink')}</Link>
            </p>
          ) : null}
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? t('common.saving') : t('auth.resetAction')}
          </Button>
        </form>
      ) : (
        <p className="mt-6 text-sm text-rose-600">
          {t('auth.resetLinkInvalid')}{' '}
          <Link to="/forgot-password" className="font-medium underline">{t('auth.requestNewLink')}</Link>
        </p>
      )}
      <Link to="/login" className="mt-4 inline-block text-sm font-medium text-teal-700 hover:underline">
        {t('auth.backToLogin')}
      </Link>
    </div>
  )
}
