import { useTranslation } from 'react-i18next'
import { cn } from '../../utils/cn.ts'

type TimeFieldProps = {
  /** 'HH:mm' on the 24-hour clock, or '' for none. */
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  className?: string
  'aria-label'?: string
}

const selectClass = 'rounded-lg border border-slate-300 bg-white px-1.5 py-1.5 text-sm disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950'
const HOURS = Array.from({ length: 12 }, (_, index) => index + 1)
const MINUTES = Array.from({ length: 12 }, (_, index) => String(index * 5).padStart(2, '0'))

/** A time picked on the 12-hour clock (hour, minutes, AM/PM) whatever the device's settings; keeps 'HH:mm'. */
export function TimeField({ value, onChange, disabled, className, 'aria-label': label }: TimeFieldProps) {
  const { i18n } = useTranslation()
  const arabic = i18n.language.startsWith('ar')
  const [hours, minutes] = value ? value.split(':').map(Number) : [Number.NaN, Number.NaN]
  const set = !Number.isNaN(hours)
  const hour12 = set ? hours % 12 || 12 : ''
  const pm = set ? hours >= 12 : false
  const minute = set ? String(minutes).padStart(2, '0') : ''
  // A minute off the 5-minute steps (typed elsewhere) stays listed.
  const minuteOptions = minute && !MINUTES.includes(minute) ? [...MINUTES, minute].sort() : MINUTES

  function update(next: { hour?: number; minute?: string; pm?: boolean }) {
    const h = next.hour ?? (set ? hours % 12 || 12 : 9)
    const m = next.minute ?? (minute || '00')
    const afternoon = next.pm ?? (set ? pm : false)
    const h24 = (h % 12) + (afternoon ? 12 : 0)
    onChange(`${String(h24).padStart(2, '0')}:${m}`)
  }

  return (
    <span dir="ltr" className={cn('inline-flex w-full items-center gap-1', className)} role="group" aria-label={label}>
      <select className={cn(selectClass, 'flex-1')} value={hour12} disabled={disabled} onChange={(event) => update({ hour: Number(event.target.value) })}>
        {set ? null : <option value="">--</option>}
        {HOURS.map((item) => <option key={item} value={item}>{item}</option>)}
      </select>
      <span aria-hidden>:</span>
      <select className={cn(selectClass, 'flex-1')} value={minute} disabled={disabled} onChange={(event) => update({ minute: event.target.value })}>
        {set ? null : <option value="">--</option>}
        {minuteOptions.map((item) => <option key={item} value={item}>{item}</option>)}
      </select>
      <select className={selectClass} value={set ? (pm ? 'pm' : 'am') : ''} disabled={disabled} onChange={(event) => update({ pm: event.target.value === 'pm' })}>
        {set ? null : <option value="">--</option>}
        <option value="am">{arabic ? 'ص' : 'AM'}</option>
        <option value="pm">{arabic ? 'م' : 'PM'}</option>
      </select>
    </span>
  )
}
