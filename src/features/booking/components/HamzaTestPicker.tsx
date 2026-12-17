import { addDays, getDay, parseISO } from 'date-fns'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../components/ui/Button.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import type { ClinicService } from '../../../types/catalog.types.ts'
import type { Clinic } from '../../../types/clinic.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatMoney, isoDate } from '../../../utils/formatDate.ts'
import { useTestSlots } from '../hooks/use-booking-portal.ts'
import { DateSelector } from './DateSelector.tsx'
import { TimeSlotSelector } from './TimeSlotSelector.tsx'

type HamzaTestPickerProps = {
  clinic: Clinic
  tests: ClinicService[]
  open: boolean
  onClose: () => void
  onPick: (testId: string, date: string, time: string) => void
  /** What was chosen before, when coming back from the details step. */
  initial?: { testId: string; date: string; time: string } | null
}

/** Picks a test, a day and a time from the clinic's own hours: no clinician to choose. */
export function HamzaTestPicker({ clinic, tests, open, onClose, onPick, initial = null }: HamzaTestPickerProps) {
  const { t, i18n } = useTranslation()
  const [testId, setTestId] = useState(initial?.testId ?? '')
  const [date, setDate] = useState(initial?.date ?? '')
  const [time, setTime] = useState(initial?.time ?? '')
  const slotsQuery = useTestSlots(clinic.slug, testId, date)

  const days = useMemo(() => Array.from({ length: 21 }, (_, index) => isoDate(addDays(new Date(), index))).filter((value) => {
    const day = getDay(parseISO(value))
    return clinic.workingHours.find((item) => item.day === day)?.enabled
  }), [clinic.workingHours])

  function close() {
    setTestId('')
    setDate('')
    setTime('')
    onClose()
  }

  return (
    <Modal title={t('booking.hamza.bookTest')} open={open} onClose={close} wide>
      <div className="space-y-5">
        <div>
          <p className="mb-3 text-sm font-medium text-slate-700 dark:text-slate-200">{t('booking.hamza.chooseTest')}</p>
          <div className="grid gap-2">
            {tests.map((test) => (
              <button
                key={test.id}
                type="button"
                aria-pressed={testId === test.id}
                onClick={() => {
                  setTestId(test.id)
                  setTime('')
                }}
                className={cn(
                  'flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-start text-sm transition',
                  testId === test.id
                    ? 'border-[#e6b422] bg-[#fbf6ea] font-semibold text-[#1c1608] ring-2 ring-[#e6b422]'
                    : 'border-slate-200 bg-white text-slate-800 hover:border-[#e6b422]',
                )}
              >
                <span className="min-w-0">{test.name}</span>
                <span className="shrink-0 text-[#a67c12]">{formatMoney(test.price, i18n.language, test.currency)}</span>
              </button>
            ))}
          </div>
        </div>
        {testId ? (
          <DateSelector
            dates={days}
            value={date}
            onChange={(next) => {
              setDate(next)
              setTime('')
            }}
          />
        ) : null}
        {testId && date ? (
          slotsQuery.isLoading
            ? <p className="text-sm text-slate-500">{t('common.loading')}</p>
            : <TimeSlotSelector slots={slotsQuery.data ?? []} value={time} onChange={setTime} />
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={close}>{t('common.cancel')}</Button>
          <Button disabled={!testId || !date || !time} onClick={() => onPick(testId, date, time)}>{t('booking.continue')}</Button>
        </div>
      </div>
    </Modal>
  )
}
