import { useQuery, useQueryClient } from '@tanstack/react-query'
import QRCode from 'qrcode'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge } from '../../../components/ui/Badge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { authApi } from '../../../services/auth-api.ts'
import { cn } from '../../../utils/cn.ts'

const statusKey = ['auth', 'two-factor']

type Setup = { secret: string; qr: string }

/** Turns two-step sign-in (an authenticator app code) on or off for the signed-in user. */
export function TwoFactorSettings() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const status = useQuery({ queryKey: statusKey, queryFn: authApi.twoFactorStatus })
  const [setup, setSetup] = useState<Setup | null>(null)
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null)
  const [disabling, setDisabling] = useState(false)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const enabled = status.data === true

  function reset() {
    setSetup(null)
    setDisabling(false)
    setCode('')
    setPassword('')
    setError('')
  }

  async function begin() {
    setBusy(true)
    setError('')
    try {
      const data = await authApi.startTwoFactorSetup()
      const qr = await QRCode.toDataURL(data.otpauthUrl, { margin: 1, width: 200 })
      setSetup({ secret: data.secret, qr })
      setCode('')
    } catch (err) {
      toast.error(getApiErrorMessage(err, t('common.errorTitle')))
    } finally {
      setBusy(false)
    }
  }

  async function confirmEnable(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const codes = await authApi.enableTwoFactor(code.trim())
      reset()
      setRecoveryCodes(codes)
      queryClient.setQueryData(statusKey, true)
      toast.success(t('settings.twoFactor.enabled'))
    } catch {
      setError(t('auth.twoFactor.wrongCode'))
    } finally {
      setBusy(false)
    }
  }

  async function confirmDisable(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await authApi.disableTwoFactor(password, code.trim())
      reset()
      setRecoveryCodes(null)
      queryClient.setQueryData(statusKey, false)
      toast.success(t('settings.twoFactor.disabled'))
    } catch (err) {
      setError(getApiErrorMessage(err, t('settings.twoFactor.disableFailed')))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={cn(cardClass, 'p-5')}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{t('settings.twoFactor.title')}</h2>
        {status.isSuccess ? (
          <Badge tone={enabled ? 'success' : 'neutral'}>{enabled ? t('settings.twoFactor.on') : t('settings.twoFactor.off')}</Badge>
        ) : null}
      </div>
      <p className="mt-1 text-sm text-slate-500">{t('settings.twoFactor.hint')}</p>

      {recoveryCodes ? (
        <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-700 dark:bg-amber-950/40">
          <p className="text-sm font-medium text-amber-900 dark:text-amber-200">{t('settings.twoFactor.recoveryTitle')}</p>
          <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">{t('settings.twoFactor.recoveryHint')}</p>
          <ul className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm" dir="ltr">
            {recoveryCodes.map((item) => <li key={item}>{item}</li>)}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                void navigator.clipboard?.writeText(recoveryCodes.join('\n')).then(() => toast.success(t('settings.twoFactor.copied')))
              }}
            >
              {t('settings.twoFactor.copy')}
            </Button>
            <Button type="button" onClick={() => setRecoveryCodes(null)}>{t('settings.twoFactor.saved')}</Button>
          </div>
        </div>
      ) : null}

      {!enabled && !setup && status.isSuccess ? (
        <Button className="mt-4" type="button" onClick={() => void begin()} disabled={busy}>{t('settings.twoFactor.turnOn')}</Button>
      ) : null}

      {setup ? (
        <form className="mt-4 space-y-4" onSubmit={confirmEnable} noValidate>
          <ol className="list-decimal space-y-1 ps-5 text-sm text-slate-600 dark:text-slate-300">
            <li>{t('settings.twoFactor.step1')}</li>
            <li>{t('settings.twoFactor.step2')}</li>
            <li>{t('settings.twoFactor.step3')}</li>
          </ol>
          <div className="flex flex-col items-center gap-2 sm:flex-row sm:items-start sm:gap-4">
            <img src={setup.qr} alt={t('settings.twoFactor.qrAlt')} width={200} height={200} className="rounded-lg bg-white p-1" />
            <div className="text-sm">
              <p className="text-slate-500">{t('settings.twoFactor.manual')}</p>
              <p className="mt-1 font-mono break-all select-all" dir="ltr">{setup.secret}</p>
            </div>
          </div>
          <Input
            label={t('auth.twoFactor.code')}
            inputMode="numeric"
            autoComplete="one-time-code"
            dir="ltr"
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
          {error ? <p className="text-sm text-rose-600">{error}</p> : null}
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || code.trim().length < 6}>{t('settings.twoFactor.confirm')}</Button>
            <Button type="button" variant="secondary" onClick={reset}>{t('common.cancel')}</Button>
          </div>
        </form>
      ) : null}

      {enabled && !disabling ? (
        <Button className="mt-4" type="button" variant="secondary" onClick={() => { reset(); setDisabling(true) }}>
          {t('settings.twoFactor.turnOff')}
        </Button>
      ) : null}

      {enabled && disabling ? (
        <form className="mt-4 space-y-4" onSubmit={confirmDisable} noValidate>
          <Input
            label={t('settings.currentPassword')}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <Input
            label={t('auth.twoFactor.code')}
            dir="ltr"
            autoComplete="one-time-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            hint={t('auth.twoFactor.recoveryHint')}
          />
          {error ? <p className="text-sm text-rose-600">{error}</p> : null}
          <div className="flex gap-2">
            <Button type="submit" variant="danger" disabled={busy || !password || code.trim().length < 6}>{t('settings.twoFactor.turnOff')}</Button>
            <Button type="button" variant="secondary" onClick={reset}>{t('common.cancel')}</Button>
          </div>
        </form>
      ) : null}
    </section>
  )
}
