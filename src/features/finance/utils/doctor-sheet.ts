import type { TFunction } from 'i18next'
import type { EarningSession } from '../../../types/billing.types.ts'
import type { XlsxCell, XlsxSheet } from '../../../utils/xlsx.ts'

const round = (value: number) => Math.round(value * 100) / 100

/**
 * One clinician's sheet, laid out like the clinics' own: a block of columns for each service
 * (patient, date, amount, the doctor's share; pulses and the pulse price for laser), side by
 * side, then the revenue, share and count of each service.
 */
export function doctorSheet(name: string, sessions: EarningSession[], t: TFunction, period?: { from: string; to: string }): XlsxSheet {
  // Paid in full, in part, or not yet.
  const paidState = (item: EarningSession) => {
    const paid = item.paid ?? item.value
    return paid >= item.value - 0.005 ? t('finance.sheet.paidFull') : paid > 0 ? t('finance.sheet.paidPart') : t('finance.sheet.unpaid')
  }
  const deductText = (item: EarningSession): XlsxCell => {
    if (item.deduct == null) return null
    return item.deductType === 'percent' ? `${item.deduct}%` : item.deduct
  }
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
    const terms = [t('finance.sheet.percent'), t('finance.sheet.deduct'), t('finance.sheet.paidCol'), t('finance.sheet.share')]
    const header = pulsed
      ? [t('finance.sheet.patient'), t('finance.sheet.date'), t('finance.sheet.pulses'), t('finance.sheet.pulsePrice'), service, ...terms]
      : [t('finance.sheet.patient'), t('finance.sheet.date'), service, ...terms]
    const termCells = (item: EarningSession): XlsxCell[] => [item.percent ?? null, deductText(item), paidState(item), item.earned]
    const rows: XlsxCell[][] = items.map((item) =>
      pulsed
        ? [item.patientName, item.date, item.pulses, item.pricePerPulse, item.value, ...termCells(item)]
        : [item.patientName, item.date, item.value, ...termCells(item)],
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
  // Every session in date order, whatever its service, to follow the month day by day.
  const byDate = [...sessions].sort((a, b) => a.date.localeCompare(b.date))
  const columns = [
    ...blocks.map((block) => ({ header: block.header, rows: block.rows })),
    { header: [name, t('finance.sheet.revenue'), t('finance.sheet.share'), t('finance.sheet.count')], rows: summary },
    {
      header: [t('finance.sheet.date'), t('finance.sheet.patient'), t('finance.sheet.service'), t('finance.sheet.revenue'), t('finance.sheet.paidCol'), t('finance.sheet.share')],
      rows: byDate.map((item): XlsxCell[] => [item.date, item.patientName, item.currency === 'USD' ? t('finance.sheet.inDollars', { service: item.serviceName }) : item.serviceName, item.value, paidState(item), item.earned]),
    },
  ]

  // The sheet opens with whose it is and the period it covers, then a blank row.
  const top = period ? 2 : 0
  const height = top + 1 + Math.max(0, ...columns.map((column) => column.rows.length))
  const rows: XlsxCell[][] = Array.from({ length: height }, () => [])
  if (period) rows[0][0] = t('finance.sheet.period', { name, from: period.from, to: period.to })
  const widths: number[] = []
  let start = 0
  for (const column of columns) {
    column.header.forEach((value, i) => {
      rows[top][start + i] = value
      widths[start + i] = i === 0 ? 24 : 13
    })
    column.rows.forEach((row, r) => row.forEach((value, i) => { rows[top + r + 1][start + i] = value }))
    // An empty column between blocks.
    widths[start + column.header.length] = 3
    start += column.header.length + 1
  }
  return { name, rows, rightToLeft: true, widths }
}
