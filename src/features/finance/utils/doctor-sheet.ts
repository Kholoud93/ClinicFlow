import type { TFunction } from 'i18next'
import type { EarningSession } from '../../../types/billing.types.ts'
import type { XlsxCell, XlsxSheet } from '../../../utils/xlsx.ts'

const round = (value: number) => Math.round(value * 100) / 100

/**
 * One clinician's sheet, laid out like the clinics' own: a block of columns for each service
 * (patient, date, amount, the doctor's share; pulses and the pulse price for laser), side by
 * side, then the revenue, share and count of each service.
 */
export function doctorSheet(name: string, sessions: EarningSession[], t: TFunction): XlsxSheet {
  // Dollar lines get their own block, so pounds and dollars are never added together. A session
  // a pound package partly covered beside a dollar invoice has a line in each.
  const byService = new Map<string, EarningSession[]>()
  for (const session of sessions) {
    const service = session.serviceName || t('finance.sheet.noService')
    const key = session.currency === 'USD' ? t('finance.sheet.inDollars', { service }) : service
    byService.set(key, [...(byService.get(key) ?? []), session])
  }
  const sessionCount = (items: EarningSession[]) => new Set(items.map((item) => item.appointmentId)).size
  const blocks = [...byService.entries()].map(([service, items]) => {
    const pulsed = items.some((item) => (item.pulses ?? 0) > 0)
    const header = pulsed
      ? [t('finance.sheet.patient'), t('finance.sheet.date'), t('finance.sheet.pulses'), t('finance.sheet.pulsePrice'), service, t('finance.sheet.share')]
      : [t('finance.sheet.patient'), t('finance.sheet.date'), service, t('finance.sheet.share')]
    const rows: XlsxCell[][] = items.map((item) =>
      pulsed
        ? [item.patientName, item.date, item.pulses, item.pricePerPulse, item.value, item.earned]
        : [item.patientName, item.date, item.value, item.earned],
    )
    return {
      service,
      header,
      rows,
      revenue: round(items.reduce((sum, item) => sum + item.value, 0)),
      share: round(items.reduce((sum, item) => sum + item.earned, 0)),
      count: sessionCount(items),
      usd: items[0]?.currency === 'USD',
    }
  })

  // A total per currency; the count is of sessions, each counted once.
  const totalOf = (label: string, usd: boolean) => {
    const part = blocks.filter((block) => block.usd === usd)
    const items = sessions.filter((item) => (item.currency === 'USD') === usd)
    return [label, round(part.reduce((sum, block) => sum + block.revenue, 0)), round(part.reduce((sum, block) => sum + block.share, 0)), sessionCount(items)]
  }
  const hasUsd = blocks.some((block) => block.usd)
  const summary: XlsxCell[][] = [
    ...blocks.map((block) => [block.service, block.revenue, block.share, block.count]),
    totalOf(t('finance.sheet.total'), false),
    ...(hasUsd ? [totalOf(t('finance.sheet.totalUsd'), true)] : []),
  ]
  const columns = [
    ...blocks.map((block) => ({ header: block.header, rows: block.rows })),
    { header: [name, t('finance.sheet.revenue'), t('finance.sheet.share'), t('finance.sheet.count')], rows: summary },
  ]

  const height = 1 + Math.max(0, ...columns.map((column) => column.rows.length))
  const rows: XlsxCell[][] = Array.from({ length: height }, () => [])
  const widths: number[] = []
  let start = 0
  for (const column of columns) {
    column.header.forEach((value, i) => {
      rows[0][start + i] = value
      widths[start + i] = i === 0 ? 24 : 13
    })
    column.rows.forEach((row, r) => row.forEach((value, i) => { rows[r + 1][start + i] = value }))
    // An empty column between blocks.
    widths[start + column.header.length] = 3
    start += column.header.length + 1
  }
  return { name, rows, rightToLeft: true, widths }
}
