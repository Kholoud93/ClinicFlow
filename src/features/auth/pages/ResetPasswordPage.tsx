import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { fieldError } from '../../../utils/forms.ts'
import { demoAccounts } from '../demo-accounts.ts'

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
  const email = params.get('email') ?? ''
  const known = demoAccounts.some((account) => account.email.toLowerCase() === email.toLowerCase())
  const form = useForm<ResetValues>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirmPassword: '' },
  })

  function onSubmit() {
    toast.success(t('auth.resetDone'))
    navigate('/login')
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">{t('auth.resetTitle')}</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t('auth.resetDescription')}</p>
      {known ? (
        <form className="mt-6 space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <Input label={t('common.email')} value={email} readOnly />
          <Input label={t('auth.newPassword')} type="password" error={fieldError(t, form.formState.errors.password?.message)} {...form.register('password')} />
          <Input label={t('auth.confirmPassword')} type="password" error={fieldError(t, form.formState.errors.confirmPassword?.message)} {...form.register('confirmPassword')} />
          <Button type="submit">{t('auth.resetAction')}</Button>
        </form>
      ) : (
        <p className="mt-6 text-sm text-rose-600">{t('auth.unknownEmail')}</p>
      )}
      <Link to="/login" className="mt-4 inline-block text-sm font-medium text-teal-700 hover:underline">
        {t('auth.backToLogin')}
      </Link>
    </div>
  )
}
