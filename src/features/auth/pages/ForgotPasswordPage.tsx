import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { fieldError } from '../../../utils/forms.ts'
import { demoAccounts } from '../demo-accounts.ts'

const schema = z.object({
  email: z.string().trim().email('email'),
})

type ForgotValues = z.infer<typeof schema>

export function ForgotPasswordPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const form = useForm<ForgotValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  })

  function onSubmit(values: ForgotValues) {
    const account = demoAccounts.find((item) => item.email.toLowerCase() === values.email.toLowerCase())
    if (!account) {
      form.setError('email', { message: 'required' })
      return
    }
    navigate(`/reset-password?email=${encodeURIComponent(account.email)}`)
  }

  const unknown = form.formState.errors.email?.message === 'required' && form.formState.isSubmitted

  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">{t('auth.forgotTitle')}</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t('auth.forgotDescription')}</p>
      <form className="mt-6 space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <Input label={t('common.email')} type="email" error={fieldError(t, unknown ? undefined : form.formState.errors.email?.message)} {...form.register('email')} />
        {unknown ? <p className="text-sm text-rose-600">{t('auth.unknownEmail')}</p> : null}
        <div className="flex items-center justify-between gap-3">
          <Link to="/login" className="text-sm font-medium text-teal-700 hover:underline">
            {t('auth.backToLogin')}
          </Link>
          <Button type="submit">{t('auth.sendReset')}</Button>
        </div>
      </form>
    </div>
  )
}
