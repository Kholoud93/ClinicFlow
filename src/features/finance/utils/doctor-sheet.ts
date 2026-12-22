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
  const byService = new Map<string, EarningSession[]>()
  for (const session of sessions) {
    const key = session.serviceName || t('finance.sheet.noService')
    byService.set(key, [...(byService.get(key) ?? []), session])
  }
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
      count: items.length,
    }
  })

  const summary: XlsxCell[][] = [
    ...blocks.map((block) => [block.service, block.revenue, block.share, block.count]),
    [
      t('finance.sheet.total'),
      round(blocks.reduce((sum, block) => sum + block.revenue, 0)),
      round(blocks.reduce((sum, block) => sum + block.share, 0)),
      blocks.reduce((sum, block) => sum + block.count, 0),
    ],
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
