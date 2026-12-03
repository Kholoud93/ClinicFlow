import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { LanguageSwitcher } from '../../components/shared/LanguageSwitcher.tsx'
import { formatDate } from '../../utils/formatDate.ts'
import { LEGAL_CONTACT_EMAIL, LEGAL_UPDATED, legalDocument, type LegalKind } from './legal-content.ts'

export function LegalPage({ kind }: { kind: LegalKind }) {
  const { t, i18n } = useTranslation()
  const doc = legalDocument(kind, i18n.language)

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-8">
        <Link to="/login" className="font-semibold text-teal-800 dark:text-teal-200">
          {t('appName')}
        </Link>
        <LanguageSwitcher />
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-16 sm:px-8">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">{doc.title}</h1>
        <p className="mt-3 text-slate-600 dark:text-slate-300">{doc.intro}</p>
        {doc.sections.map((section) => (
          <section key={section.heading} className="mt-8">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="mt-2 leading-relaxed text-slate-700 dark:text-slate-300">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
        <section className="mt-8">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">{t('legal.contact')}</h2>
          <p className="mt-2 text-slate-700 dark:text-slate-300">
            <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="font-medium text-teal-700 hover:underline" dir="ltr">
              {LEGAL_CONTACT_EMAIL}
            </a>
          </p>
        </section>
        <p className="mt-10 text-sm text-slate-500">{t('legal.updated', { date: formatDate(LEGAL_UPDATED, i18n.language) })}</p>
      </main>
    </div>
  )
}

export function LegalLinks({ className }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <nav className={className} aria-label={t('legal.label')}>
      <Link to="/privacy" className="hover:underline">{t('legal.privacy')}</Link>
      <span aria-hidden className="mx-2">·</span>
      <Link to="/terms" className="hover:underline">{t('legal.terms')}</Link>
    </nav>
  )
}
