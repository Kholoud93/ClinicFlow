import { Copy, MessageCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { buttonClassName, controlClass } from '../../../components/ui/styles.ts'
import { cn } from '../../../utils/cn.ts'
import { whatsappNumber } from '../admin-data.ts'

type Props = {
  open: boolean
  onClose: () => void
  title: string
  clinicName: string
  ownerName: string
  email: string
  phone: string
  /** Left out when the owner already had an account and keeps their password. */
  password?: string
  slug: string
}

/** The sign-in details for a clinic owner, ready to copy or send on WhatsApp. */
export function WelcomeMessage({ open, onClose, title, clinicName, ownerName, email, phone, password, slug }: Props) {
  const { t } = useTranslation()
  const origin = window.location.origin
  const text = [
    t('admin.welcome.greeting', { name: ownerName || '' }).trim(),
    t('admin.welcome.ready', { clinic: clinicName }),
    '',
    `${t('admin.welcome.loginUrl')} ${origin}/login`,
    `${t('admin.welcome.email')} ${email}`,
    password ? `${t('admin.welcome.password')} ${password}` : t('admin.welcome.samePassword'),
    '',
    `${t('admin.welcome.bookingUrl')} ${origin}/book/${slug}`,
    password ? t('admin.welcome.changePassword') : '',
  ].filter((line, index, lines) => line !== '' || (lines[index - 1] ?? '') !== '').join('\n').trim()

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(t('admin.welcome.copied'))
    } catch {
      toast.error(t('admin.welcome.copyFailed'))
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={title} description={t('admin.welcome.description')}>
      <textarea readOnly value={text} rows={10} className={cn(controlClass, 'font-body leading-relaxed')} onFocus={(event) => event.currentTarget.select()} />
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => void copy()}>
          <Copy className="h-4 w-4" aria-hidden />
          {t('admin.welcome.copy')}
        </Button>
        {phone ? (
          <a
            className={buttonClassName('primary')}
            href={`https://wa.me/${whatsappNumber(phone)}?text=${encodeURIComponent(text)}`}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle className="h-4 w-4" aria-hidden />
            {t('admin.welcome.whatsapp')}
          </a>
        ) : null}
        <Button type="button" variant="secondary" onClick={onClose}>{t('common.close')}</Button>
      </div>
    </Modal>
  )
}
