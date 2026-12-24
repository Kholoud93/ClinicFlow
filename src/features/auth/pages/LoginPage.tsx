import { clinicSlugForHost } from '../../../config/clinic-domains.ts'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState, type FormEvent } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { fromApiStaffRole } from '../../../services/mappers.ts'
import { platformApi, type Invitation, type LoginSession } from '../../../services/platform-api.ts'
import { cn } from '../../../utils/cn.ts'
import { fieldError } from '../../../utils/forms.ts'
import { useAuth } from '../use-auth.ts'
import { demoAccounts } from '../demo-accounts.ts'
import { DemoLogin } from '../../demo/DemoLogin.tsx'

// The development seed accounts are listed only in development. Visitors get
// the public demo clinic instead (DemoLogin), when the platform has built it.
const showDemoAccounts = import.meta.env.DEV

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
  // Set when the account uses two-step verification and the password was right.
  const [challenge, setChallenge] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [verifying, setVerifying] = useState(false)
  // Set when clinics invited this existing account: it answers them before going in.
  const [invited, setInvited] = useState<{ data: LoginSession; items: Invitation[]; joined: string | null } | null>(null)
  const [answering, setAnswering] = useState<string | null>(null)
  const [demoSigningIn, setDemoSigningIn] = useState(false)
  const form = useForm<LoginValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  })

  if (session) {
    return <Navigate to={session.role === 'platform' ? '/admin' : '/app'} replace />
  }

  function enter(data: LoginSession, clinicId: string | null = null) {
    const role = data.user.isPlatformAdmin ? 'platform' : 'clinic'
    login({
      name: data.user.fullName,
      photo: data.user.photo ?? '',
      email: data.user.email,
      role,
      clinicId: clinicId ?? data.memberships[0]?.clinic.id ?? null,
      token: data.token,
    })
    navigate(role === 'platform' ? '/admin' : '/app')
  }

  function start(data: LoginSession) {
    if (data.invitations?.length) {
      setInvited({ data, items: data.invitations, joined: null })
      return
    }
    enter(data)
  }

  async function answer(invitation: Invitation, accept: boolean) {
    if (!invited) return
    setSubmitError('')
    setAnswering(invitation.id)
    try {
      await platformApi.answerInvitation(invited.data.token, invitation.id, accept)
      const items = invited.items.filter((item) => item.id !== invitation.id)
      const joined = accept ? invitation.clinic.id : invited.joined
      if (items.length === 0) enter(invited.data, joined)
      else setInvited({ ...invited, items, joined })
    } catch (error) {
      setSubmitError(getApiErrorMessage(error, t('common.errorMessage')))
    } finally {
      setAnswering(null)
    }
  }

  async function onSubmit(values: LoginValues) {
    setSubmitError('')
    try {
      const data = await platformApi.login(values.email, values.password)
      if ('twoFactorRequired' in data) {
        setChallenge(data.challengeToken)
        setCode('')
        return
      }
      start(data)
    } catch (error) {
      setSubmitError(getApiErrorMessage(error, t('auth.invalid')))
    }
  }

  async function signInToDemo(email: string, password: string) {
    form.reset({ email, password })
    setDemoSigningIn(true)
    try {
      await onSubmit({ email, password })
    } finally {
      setDemoSigningIn(false)
    }
  }

  async function onVerify(event: FormEvent) {
    event.preventDefault()
    if (!challenge || code.trim().length < 6) return
    setSubmitError('')
    setVerifying(true)
    try {
      start(await platformApi.loginTwoFactor(challenge, code.trim()))
    } catch {
      setSubmitError(t('auth.twoFactor.wrongCode'))
    } finally {
      setVerifying(false)
    }
  }

  if (invited) {
    return (
      <div className={cn(cardClass, 'login-card p-6 sm:p-8')}>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">{t('auth.invitations.title')}</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t('auth.invitations.prompt')}</p>
        <ul className="mt-6 space-y-3">
          {invited.items.map((item) => (
            <li key={item.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <p className="font-medium text-slate-900 dark:text-slate-50">{item.clinic.name}</p>
              <p className="text-sm text-slate-600 dark:text-slate-300">{t(`roles.${fromApiStaffRole(item.role)}.name`)}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" disabled={answering !== null} onClick={() => answer(item, true)}>{t('auth.invitations.accept')}</Button>
                <Button type="button" variant="secondary" disabled={answering !== null} onClick={() => answer(item, false)}>{t('auth.invitations.decline')}</Button>
              </div>
            </li>
          ))}
        </ul>
        {submitError ? <p className="mt-4 text-sm text-rose-600">{submitError}</p> : null}
        <div className="mt-6 flex justify-end">
          <button type="button" className="text-sm font-medium text-teal-700 hover:underline" onClick={() => enter(invited.data, invited.joined)}>
            {t('auth.invitations.later')}
          </button>
        </div>
      </div>
    )
  }

  if (challenge) {
    return (
      <div className={cn(cardClass, 'login-card p-6 sm:p-8')}>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">{t('auth.twoFactor.title')}</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t('auth.twoFactor.prompt')}</p>
        <form className="mt-6 space-y-4" onSubmit={onVerify} noValidate>
          <Input
            label={t('auth.twoFactor.code')}
            inputMode="numeric"
            autoComplete="one-time-code"
            dir="ltr"
            autoFocus
            value={code}
            onChange={(event) => setCode(event.target.value)}
            hint={t('auth.twoFactor.recoveryHint')}
          />
          {submitError ? <p className="text-sm text-rose-600">{submitError}</p> : null}
          <div className="flex items-center justify-between gap-3">
            <button type="button" className="text-sm font-medium text-teal-700 hover:underline" onClick={() => { setChallenge(null); setSubmitError('') }}>
              {t('auth.twoFactor.back')}
            </button>
            <Button type="submit" disabled={verifying || code.trim().length < 6}>{t('auth.twoFactor.verify')}</Button>
          </div>
        </form>
      </div>
    )
  }

  return (
    <div className={cn(cardClass, 'login-card p-6 sm:p-8')}>
      <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">
        <span className="mb-2 block h-1.5 w-14 rounded-full bg-gradient-to-r from-teal-500 via-sky-500 to-amber-400 rtl:bg-gradient-to-l" />
        {t('auth.loginTitle')}
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t(clinicSlugForHost() ? 'auth.loginDescriptionClinic' : 'auth.loginDescription')}</p>
      <form className="mt-6 space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <Input label={t('common.email')} type="email" autoComplete="username" error={fieldError(t, form.formState.errors.email?.message)} required {...form.register('email')} />
        <Input label={t('common.password')} type="password" autoComplete="current-password" error={fieldError(t, form.formState.errors.password?.message)} required {...form.register('password')} />
        {submitError ? <p className="text-sm text-rose-600">{submitError}</p> : null}
        <div className="flex items-center justify-between gap-3">
          <Link to="/forgot-password" className="text-sm font-medium text-teal-700 hover:underline">
            {t('auth.forgot')}
          </Link>
          <Button type="submit" disabled={form.formState.isSubmitting}>{t('auth.loginTitle')}</Button>
        </div>
      </form>
      <DemoLogin busy={demoSigningIn || form.formState.isSubmitting} onSignIn={(email, password) => void signInToDemo(email, password)} />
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
