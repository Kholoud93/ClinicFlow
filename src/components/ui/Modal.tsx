import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

type ModalProps = {
  title: string
  description?: string
  open: boolean
  onClose: () => void
  children: ReactNode
  wide?: boolean
}

export function Modal({ title, description, open, onClose, children, wide = false }: ModalProps) {
  const { t } = useTranslation()

  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fade-in fixed inset-0 z-50 bg-slate-950/50" />
        <Dialog.Content
          className={`fade-in fixed top-1/2 left-1/2 z-50 max-h-[90vh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900 ${wide ? 'max-w-2xl' : 'max-w-lg'}`}
          onInteractOutside={(event) => {
            const target = event.target
            if (target instanceof Element && target.closest('[data-date-picker], [data-select-menu]')) {
              event.preventDefault()
            }
          }}
          onPointerDownOutside={(event) => {
            const target = event.target
            if (target instanceof Element && target.closest('[data-date-picker], [data-select-menu]')) {
              event.preventDefault()
            }
          }}
          onFocusOutside={(event) => {
            const target = event.target
            if (target instanceof Element && target.closest('[data-date-picker], [data-select-menu]')) {
              event.preventDefault()
            }
          }}
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                {title}
              </Dialog.Title>
              <Dialog.Description className={description ? 'mt-1 text-sm text-slate-500' : 'sr-only'}>
                {description ?? title}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label={t('common.close')}
              className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
