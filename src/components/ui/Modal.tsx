import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { clearUnsaved, hasUnsaved } from '../../lib/unsaved.ts'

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
  const content = useRef<HTMLDivElement>(null)
  const [asking, setAsking] = useState(false)

  // Closing with the X, Escape or a click outside asks first when something typed isn't saved.
  function requestClose() {
    if (content.current && hasUnsaved(content.current)) setAsking(true)
    else onClose()
  }

  return (
    <>
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) requestClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fade-in fixed inset-0 z-50 bg-slate-950/50" />
        <Dialog.Content
          ref={content}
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
    {asking ? (
      <Dialog.Root open onOpenChange={(next) => { if (!next) setAsking(false) }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fade-in fixed inset-0 z-[60] bg-slate-950/40" />
          <Dialog.Content className="fade-in fixed top-1/2 left-1/2 z-[60] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <Dialog.Title className="text-lg font-semibold text-slate-900 dark:text-slate-50">{t('unsaved.title')}</Dialog.Title>
            <Dialog.Description className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t('unsaved.message')}</Dialog.Description>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium dark:border-slate-700" onClick={() => setAsking(false)}>{t('unsaved.stay')}</button>
              <button
                type="button"
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-medium text-white"
                onClick={() => {
                  if (content.current) clearUnsaved(content.current)
                  setAsking(false)
                  onClose()
                }}
              >
                {t('unsaved.leave')}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    ) : null}
    </>
  )
}
