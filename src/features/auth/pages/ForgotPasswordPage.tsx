import { zodResolver } from '@hookform/resolvers/zod'
import { MailCheck } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { z } from 'zod'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { cn } from '../../../utils/cn.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { authApi } from '../../../services/auth-api.ts'
import { fieldError } from '../../../utils/forms.ts'

const schema = z.object({
  email: z.string().trim().email('email'),
})

type ForgotValues = z.infer<typeof schema>

export function ForgotPasswordPage() {
  const { t } = useTranslation()
  const [sentTo, setSentTo] = useState('')
  const [error, setError] = useState('')
  const form = useForm<ForgotValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  })

  async function onSubmit(values: ForgotValues) {
    setError('')
    try {
      await authApi.forgotPassword(values.email)
      setSentTo(values.email)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, t('common.errorMessage')))
    }
  }

  if (sentTo) {
    return (
      <div className={cn(cardClass, 'login-card p-6 sm:p-8')}>
        <MailCheck className="h-10 w-10 text-teal-700" aria-hidden />
        <h1 className="mt-4 text-2xl font-semibold text-slate-900 dark:text-slate-50">{t('auth.checkEmailTitle')}</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t('auth.checkEmailDescription', { email: sentTo })}</p>
        <Link to="/login" className="mt-6 inline-block text-sm font-medium text-teal-700 hover:underline">
          {t('auth.backToLogin')}
        </Link>
      </div>
    )
  }

  return (
    <div className={cn(cardClass, 'login-card p-6 sm:p-8')}>
      <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">{t('auth.forgotTitle')}</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t('auth.forgotDescription')}</p>
      <form className="mt-6 space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <Input
          label={t('common.email')}
          type="email"
          autoComplete="username"
          error={fieldError(t, form.formState.errors.email?.message)}
          required {...form.register('email')}
        />
        {error ? <p className="text-sm text-rose-600">{error}</p> : null}
        <div className="flex items-center justify-between gap-3">
          <Link to="/login" className="text-sm font-medium text-teal-700 hover:underline">
            {t('auth.backToLogin')}
          </Link>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? t('common.saving') : t('auth.sendReset')}
          </Button>
        </div>
      </form>
    </div>
  )
}
