import { LogIn, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useDemoAccounts, type DemoAccount } from './demo-api.ts'

type DemoLoginProps = {
  busy: boolean
  onSignIn: (email: string, password: string) => void
}

/** One-click sign-ins to the public demo clinic, shown only while it exists. */
export function DemoLogin({ busy, onSignIn }: DemoLoginProps) {
  const { t } = useTranslation()
  const demo = useDemoAccounts()
  const { accounts = [], password } = demo.data ?? {}
  if (!accounts.length || !password) return null

  return (
    <section className="mt-6 rounded-2xl border border-teal-200 bg-teal-50/60 p-4 dark:border-teal-900 dark:bg-teal-950/30">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-teal-900 dark:text-teal-100">
        <Sparkles className="h-4 w-4" aria-hidden="true" />
        {t('demo.title')}
      </h2>
      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{t('demo.hint')}</p>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {accounts.map((account: DemoAccount) => (
          <button
            key={account.email}
            type="button"
            disabled={busy}
            onClick={() => onSignIn(account.email, password)}
            className="group flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-sm font-medium text-slate-700 transition hover:border-teal-400 hover:text-teal-800 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <LogIn className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:text-teal-600 rtl:-scale-x-100" aria-hidden="true" />
            <span className="truncate">{t(`demo.roles.${account.role}`)}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
