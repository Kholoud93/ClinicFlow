import * as Dialog from '@radix-ui/react-dialog'
import { useTranslation } from 'react-i18next'
import { cn } from '../utils/cn.ts'
import { SideNav } from './Sidebar.tsx'
import type { NavItem } from './navigation.tsx'

type MobileNavigationProps = {
  open: boolean
  onClose: () => void
  items: NavItem[]
  tone: 'light' | 'ink'
}

export function MobileNavigation({ open, onClose, items, tone }: MobileNavigationProps) {
  const { t } = useTranslation()

  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fade-in fixed inset-0 z-40 bg-slate-950/50 lg:hidden" />
        <Dialog.Content
          className={cn(
            'page-enter fixed inset-y-0 start-0 z-50 flex w-72 flex-col shadow-xl lg:hidden',
            tone === 'ink' ? 'bg-slate-950 text-white' : 'bg-white dark:bg-slate-900',
          )}
        >
          <Dialog.Title className="sr-only">{t('common.menu')}</Dialog.Title>
          <Dialog.Description className="sr-only">{t('common.menu')}</Dialog.Description>
          <SideNav items={items} tone={tone} onNavigate={onClose} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
