import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { platformApi } from '../../../services/platform-api.ts'
import { cn } from '../../../utils/cn.ts'
import { fieldError } from '../../../utils/forms.ts'
import { useAuth } from '../use-auth.ts'
import { demoAccounts } from '../demo-accounts.ts'

// Seed accounts are listed only in development, or when a demo deployment
// opts in with VITE_SHOW_DEMO_ACCOUNTS=true.
const showDemoAccounts = import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO_ACCOUNTS === 'true'

const schema = z.object({
  email: z.string().trim().email('email'),
  password: z.string().min(8, 'password'),
})

type LoginValues = z.infer<typeof schema>

export function LoginPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { session, login } = useAuth()
  const [submitError, setSubmitError] = useState('')
  const form = useForm<LoginValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  })

  if (session) {
    return <Navigate to={session.role === 'platform' ? '/admin' : '/app'} replace />
  }

  async function onSubmit(values: LoginValues) {
    setSubmitError('')
    try {
      const data = await platformApi.login(values.email, values.password)
      const role = data.user.isPlatformAdmin ? 'platform' : 'clinic'
      login({
        name: data.user.fullName,
        email: data.user.email,
        role,
        clinicId: data.memberships[0]?.clinic.id ?? null,
        token: data.token,
      })
      navigate(role === 'platform' ? '/admin' : '/app')
    } catch (error) {
      setSubmitError(getApiErrorMessage(error, t('auth.invalid')))
    }
  }

  return (
    <div className={cn(cardClass, 'login-card p-6 sm:p-8')}>
      <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">
        <span className="mb-2 block h-1.5 w-14 rounded-full bg-gradient-to-r from-teal-500 via-sky-500 to-amber-400 rtl:bg-gradient-to-l" />
        {t('auth.loginTitle')}
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t('auth.loginDescription')}</p>
      <form className="mt-6 space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <Input label={t('common.email')} type="email" autoComplete="username" error={fieldError(t, form.formState.errors.email?.message)} {...form.register('email')} />
        <Input label={t('common.password')} type="password" autoComplete="current-password" error={fieldError(t, form.formState.errors.password?.message)} {...form.register('password')} />
        {submitError ? <p className="text-sm text-rose-600">{submitError}</p> : null}
        <div className="flex items-center justify-between gap-3">
          <Link to="/forgot-password" className="text-sm font-medium text-teal-700 hover:underline">
            {t('auth.forgot')}
          </Link>
          <Button type="submit" disabled={form.formState.isSubmitting}>{t('auth.loginTitle')}</Button>
        </div>
      </form>
      {showDemoAccounts ? (
        <section className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">{t('auth.demoTitle')}</h2>
        <div className="mt-3 space-y-3">
          {demoAccounts.map((account) => (
            <button
              key={account.email}
              type="button"
              className="block w-full rounded-xl border border-slate-200 px-3 py-2 text-start transition duration-200 hover:-translate-y-0.5 hover:border-teal-300 hover:bg-teal-50 motion-reduce:transform-none dark:border-slate-700 dark:hover:border-teal-700 dark:hover:bg-slate-800"
              onClick={() => form.reset({ email: account.email, password: account.password })}
            >
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-100">{t(account.labelKey)}</span>
              <span className="block text-xs text-slate-500">{account.email}</span>
              <span className="block text-xs text-slate-500">{account.password}</span>
            </button>
          ))}
        </div>
      </section>
      ) : null}
    </div>
  )
}
