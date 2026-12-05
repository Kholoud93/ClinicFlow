import type { TFunction } from 'i18next'
import type { CashClosing } from '../../types/front-desk.types.ts'
import { formatMoney, formatTimestamp } from '../../utils/formatDate.ts'

/** The closing as a WhatsApp message for the clinic owner. */
export function closingMessage(t: TFunction, language: string, clinicName: string, closing: CashClosing) {
  const money = (value: number) => formatMoney(value, language)
  const others = Object.entries(closing.byMethod)
    .filter(([method, value]) => method !== 'cash' && value)
    .map(([method, value]) => `• ${t(`methods.${method}`)}: ${money(value ?? 0)}`)
  const difference = closing.difference === 0
    ? t('drawer.message.exact')
    : closing.difference < 0
      ? t('drawer.message.short', { amount: money(-closing.difference) })
      : t('drawer.message.over', { amount: money(closing.difference) })
  return [
    t('drawer.message.title', { clinic: clinicName }),
    t('drawer.message.period', { from: formatTimestamp(closing.from, language), to: formatTimestamp(closing.to, language) }),
    '',
    t('drawer.message.expected', { amount: money(closing.expectedCash) }),
    t('drawer.message.counted', { amount: money(closing.countedCash) }),
    difference,
    ...(others.length ? ['', t('drawer.message.otherMethods'), ...others] : []),
    '',
    t('drawer.message.movements', { count: closing.movements }),
    t('drawer.message.closedBy', { name: closing.closedByName }),
    ...(closing.notes ? [t('drawer.message.notes', { notes: closing.notes })] : []),
  ].join('\n')
}
