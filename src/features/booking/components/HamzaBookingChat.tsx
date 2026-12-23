import { BotMessageSquare, ExternalLink, Send, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { bookingApi, portalApi } from '../../../services/clinic-api.ts'
import type { ClinicService, Specialty } from '../../../types/catalog.types.ts'
import type { Clinic } from '../../../types/clinic.types.ts'
import type { Doctor } from '../../../types/doctor.types.ts'
import { cn } from '../../../utils/cn.ts'
import { contentText } from '../../../utils/content.ts'
import { clinicTodayIso, formatDate, formatTime } from '../../../utils/formatDate.ts'
import { servicePriceLabel } from '../../../utils/service-price.ts'

type Option = { id: string; label: string; hint?: string; run: () => void }
type Line = { id: number; from: 'bot' | 'me'; body: ReactNode }
type Field = 'name' | 'phone' | 'dob' | null

type Draft = {
  byArrival?: boolean
  doctor?: Doctor
  specialtyId?: string
  service?: ClinicService
  date?: string
  time?: string
  name?: string
  phone?: string
  gender?: 'female' | 'male'
  dateOfBirth?: string
}

type ChatProps = {
  slug: string
  clinic: Clinic
  specialties: Specialty[]
  doctors: Doctor[]
  services: ClinicService[]
  whatsappHref: string
  address: string
  phone: string
  /** How the site names a clinician, with their title (e.g. Dr. Mohammed Hamza). */
  nameOf: (doctor: Doctor) => string
}

function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay()

/** A guided booking chat: the visitor taps their way to a booked visit, no typing but their details. */
export function HamzaBookingChat({ slug, clinic, specialties, doctors, services, whatsappHref, address, phone, nameOf }: ChatProps) {
  const { t, i18n } = useTranslation()
  const c = (key: string, options: Record<string, unknown> = {}) => t(`booking.hamza.chat.${key}`, options)
  const language = i18n.language
  const [open, setOpen] = useState(false)
  const [lines, setLines] = useState<Line[]>([])
  const [options, setOptions] = useState<Option[]>([])
  const [field, setField] = useState<Field>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const draft = useRef<Draft>({})
  const nextId = useRef(0)
  const end = useRef<HTMLDivElement>(null)

  const active = doctors.filter((item) => item.status === 'active')
  const serviceName = (item: ClinicService) => contentText(t, item.nameKey, item.name)
  const specialtyName = (id: string) => {
    const item = specialties.find((entry) => entry.id === id)
    return item ? contentText(t, item.nameKey, item.name) : ''
  }
  const offered = (doctor: Doctor) => services.filter((item) => item.active && doctor.serviceIds.includes(item.id))
  const bookable = active.filter((doctor) => offered(doctor).length > 0)

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [lines, options, field])

  function say(from: Line['from'], body: ReactNode) {
    nextId.current += 1
    const id = nextId.current
    setLines((current) => [...current, { id, from, body }])
  }

  function ask(body: ReactNode, next: Option[], input: Field = null) {
    say('bot', body)
    setOptions(next)
    setField(input)
  }

  /** The visitor's tap, echoed as their message, then the next step. */
  const pick = (label: string, run: () => void) => () => {
    say('me', label)
    setOptions([])
    run()
  }

  function start() {
    draft.current = {}
    ask(c('hello', { clinic: clinic.name }), [
      { id: 'book', label: c('book'), run: pick(c('book'), chooseHow) },
      { id: 'where', label: c('where'), run: pick(c('where'), showContact) },
      { id: 'human', label: c('talkToUs'), run: pick(c('talkToUs'), talkToUs) },
    ])
  }

  function menu(): Option[] {
    return [
      { id: 'book', label: c('bookAnother'), run: pick(c('bookAnother'), chooseHow) },
      { id: 'where', label: c('where'), run: pick(c('where'), showContact) },
      { id: 'human', label: c('talkToUs'), run: pick(c('talkToUs'), talkToUs) },
    ]
  }

  function showContact() {
    ask(
      <>
        <p>{c('address', { address })}</p>
        <p>{c('phone')} <a className="font-semibold underline" href={`tel:${phone}`} dir="ltr">{phone}</a></p>
      </>,
      menu(),
    )
  }

  function talkToUs() {
    ask(
      <p>
        {c('whatsappLine')}{' '}
        <a href={whatsappHref} target="_blank" rel="noreferrer" className="font-semibold underline">{c('openWhatsapp')}</a>
      </p>,
      menu(),
    )
  }

  function chooseHow() {
    if (!bookable.length) {
      ask(c('noDoctors'), menu())
      return
    }
    ask(c('whoWith'), [
      ...bookable.map((doctor) => ({
        id: doctor.id,
        label: nameOf(doctor),
        hint: specialtyName(doctor.specialtyId),
        run: pick(nameOf(doctor), () => chooseDoctor(doctor)),
      })),
      { id: 'help', label: c('notSure'), run: pick(c('notSure'), chooseSpecialty) },
    ])
  }

  function chooseSpecialty() {
    const ids = [...new Set(bookable.flatMap((doctor) => offered(doctor).map((item) => item.specialtyId)))]
    ask(c('whichCare'), ids.map((id) => ({
      id,
      label: specialtyName(id),
      run: pick(specialtyName(id), () => {
        const matching = bookable.filter((doctor) => offered(doctor).some((item) => item.specialtyId === id))
        draft.current.specialtyId = id
        ask(c('theseDoctors', { count: matching.length }), matching.map((doctor) => ({
          id: doctor.id,
          label: nameOf(doctor),
          run: pick(nameOf(doctor), () => chooseDoctor(doctor, id)),
        })))
      }),
    })))
  }

  function chooseDoctor(doctor: Doctor, specialtyId?: string) {
    draft.current.doctor = doctor
    const list = offered(doctor).filter((item) => !specialtyId || item.specialtyId === specialtyId)
    if (list.length === 1) {
      chooseService(list[0], true)
      return
    }
    ask(c('whichService', { doctor: nameOf(doctor) }), list.map((item) => ({
      id: item.id,
      label: serviceName(item),
      hint: `${servicePriceLabel(t, item, language)} · ${c('minutes', { count: item.durationMinutes })}`,
      run: pick(serviceName(item), () => chooseService(item)),
    })))
  }

  function chooseService(service: ClinicService, only = false) {
    draft.current.service = service
    draft.current.specialtyId = service.specialtyId
    const doctor = draft.current.doctor as Doctor
    const details = c('serviceDetails', {
      service: serviceName(service),
      price: servicePriceLabel(t, service, language),
      minutes: service.durationMinutes,
      mode: service.mode === 'online' ? c('online') : c('inPerson'),
    })
    say('bot', only ? `${nameOf(doctor)} · ${details}` : details)
    chooseDay()
  }

  function chooseDay(from = 0) {
    const doctor = draft.current.doctor as Doctor
    const today = clinicTodayIso(clinic.timezone)
    const days: string[] = []
    for (let offset = from; offset < from + 30 && days.length < 6; offset += 1) {
      const date = addDays(today, offset)
      const hours = doctor.workingHours.find((item) => item.day === weekday(date))
      if (!doctor.workingHours.length || hours?.enabled) days.push(date)
    }
    const last = days.at(-1)
    ask(c('whichDay'), [
      ...days.map((date) => ({
        id: date,
        label: date === today ? c('today') : formatDate(date, language),
        run: pick(formatDate(date, language), () => void chooseTime(date, days, from)),
      })),
      ...(last ? [{ id: 'later', label: c('laterDays'), run: pick(c('laterDays'), () => chooseDay(Math.round((Date.parse(last) - Date.parse(today)) / 86_400_000) + 1)) }] : []),
    ])
  }

  async function chooseTime(date: string, days: string[], from: number) {
    const { doctor, service } = draft.current as Required<Pick<Draft, 'doctor' | 'service'>>
    setBusy(true)
    try {
      const slots = (await bookingApi.slots(slug, doctor.id, date, service.id)).filter((item) => item.available)
      if (!slots.length) {
        say('bot', c('dayFull'))
        chooseDay(from)
        return
      }
      draft.current.date = date
      ask(c('whichTime', { date: formatDate(date, language) }), [
        ...slots.slice(0, 18).map((slot) => ({
          id: slot.time,
          label: slot.byArrival ? t('appointments.byArrival') : formatTime(slot.time, language),
          run: pick(slot.byArrival ? t('appointments.byArrival') : formatTime(slot.time, language), () => {
            draft.current.time = slot.time
            draft.current.byArrival = Boolean(slot.byArrival)
            ask(c('yourName'), [], 'name')
          }),
        })),
        { id: 'other-day', label: c('otherDay'), run: pick(c('otherDay'), () => chooseDay(from)) },
      ])
    } catch {
      ask(c('error'), [{ id: 'retry', label: c('retry'), run: pick(c('retry'), () => void chooseTime(date, days, from)) }, ...menu()])
    } finally {
      setBusy(false)
    }
  }

  function submitField(event: FormEvent) {
    event.preventDefault()
    const value = text.trim()
    if (!value || !field) return
    if (field === 'name') {
      const parts = value.split(/\s+/)
      if (parts.length < 2 || parts.slice(1).join(' ').length < 2) {
        say('me', value)
        setText('')
        ask(c('fullNamePlease'), [], 'name')
        return
      }
      say('me', value)
      setText('')
      draft.current.name = value
      ask(c('yourPhone'), [], 'phone')
      return
    }
    if (field === 'phone') {
      const digits = value.replace(/[^\d+]/g, '')
      say('me', value)
      setText('')
      if (digits.replace(/\D/g, '').length < 8) {
        ask(c('phoneInvalid'), [], 'phone')
        return
      }
      draft.current.phone = digits
      ask(c('gender'), [
        { id: 'female', label: c('female'), run: pick(c('female'), () => { draft.current.gender = 'female'; ask(c('birth'), [], 'dob') }) },
        { id: 'male', label: c('male'), run: pick(c('male'), () => { draft.current.gender = 'male'; ask(c('birth'), [], 'dob') }) },
      ])
      return
    }
    if (field === 'dob') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value >= clinicTodayIso(clinic.timezone)) return
      say('me', formatDate(value, language))
      setText('')
      draft.current.dateOfBirth = value
      review()
    }
  }

  function review() {
    const d = draft.current as Required<Draft>
    ask(
      <>
        <p className="font-semibold">{c('reviewTitle')}</p>
        <ul className="mt-1 space-y-0.5">
          <li>{nameOf(d.doctor)} · {serviceName(d.service)}</li>
          <li>{formatDate(d.date, language)} · {d.byArrival ? t('appointments.byArrival') : <span dir="ltr">{formatTime(d.time, language)}</span>}</li>
          <li>{servicePriceLabel(t, d.service, language)}</li>
          <li>{d.name} · <span dir="ltr">{d.phone}</span></li>
        </ul>
      </>,
      [
        { id: 'confirm', label: c('confirm'), run: pick(c('confirm'), () => void book()) },
        { id: 'restart', label: c('startOver'), run: pick(c('startOver'), chooseHow) },
      ],
    )
  }

  async function book() {
    const d = draft.current as Required<Draft>
    const [firstName, ...rest] = d.name.split(/\s+/)
    setBusy(true)
    try {
      const result = await bookingApi.create({
        slug,
        specialtyId: d.specialtyId,
        doctorId: d.doctor.id,
        serviceId: d.service.id,
        date: d.date,
        time: d.time,
        firstName,
        lastName: rest.join(' '),
        phone: d.phone,
        email: '',
        gender: d.gender,
        dateOfBirth: d.dateOfBirth,
        reason: '',
      })
      let turn: { number: number; total: number } | null = null
      if (result.visitToken) {
        turn = (await portalApi.visit(result.visitToken).catch(() => null))?.dayTurn ?? null
      }
      const link = result.visitToken ? `${window.location.origin}/v/${result.visitToken}` : ''
      ask(
        <>
          <p className="font-semibold">{c('booked')}</p>
          <p>{c('reference')} <span className="font-semibold" dir="ltr">{result.reference}</span></p>
          {turn ? <p>{c('turn', { number: turn.number, total: turn.total })}</p> : null}
          {link ? (
            <a href={link} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#1c1608] px-3 py-1.5 text-sm font-semibold text-[#f8e7a8]">
              <ExternalLink className="h-4 w-4" aria-hidden />
              {c('followLink')}
            </a>
          ) : (
            <p>{c('linkOnWhatsapp')}</p>
          )}
          {link ? <p className="mt-1 text-xs">{c('keepLink')}</p> : null}
        </>,
        menu(),
      )
    } catch {
      ask(c('slotTaken'), [{ id: 'other', label: c('otherTime'), run: pick(c('otherTime'), () => chooseDay()) }, ...menu()])
    } finally {
      setBusy(false)
    }
  }

  function toggle() {
    if (!open && !lines.length) start()
    setOpen((value) => !value)
  }

  return (
    <>
      <div className="fixed bottom-20 end-4 z-40 flex items-center gap-2 lg:bottom-24 lg:end-6">
        {open ? null : (
          <button
            type="button"
            onClick={toggle}
            className="rounded-full bg-white px-3.5 py-2 text-sm font-semibold text-[#1c1608] shadow-lg ring-1 ring-fuchsia-200"
          >
            {c('open')}
          </button>
        )}
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-label={c('open')}
          className="relative flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 via-fuchsia-500 to-amber-400 text-white shadow-[0_12px_30px_-8px_rgba(168,85,247,0.75)] ring-4 ring-white transition hover:scale-105"
        >
          {open ? null : <span className="absolute inset-0 rounded-full bg-fuchsia-400/60 motion-safe:animate-ping" aria-hidden />}
          {open ? <X className="relative h-7 w-7" /> : <BotMessageSquare className="relative h-8 w-8" />}
          {open ? null : (
            <span className="absolute -top-1 -end-1 flex h-6 w-6 items-center justify-center rounded-full bg-white text-fuchsia-600 shadow" aria-hidden>
              <Sparkles className="h-3.5 w-3.5" />
            </span>
          )}
        </button>
      </div>
      {open ? (
        <section
          role="dialog"
          aria-label={c('title')}
          className="hamza-chat fixed inset-x-3 bottom-40 top-20 z-50 flex flex-col overflow-hidden rounded-3xl border border-[#e6d7a8] bg-[#fffdf7] shadow-2xl sm:inset-x-auto sm:end-6 sm:top-auto sm:h-[min(640px,calc(100vh-11rem))] sm:w-[380px] lg:bottom-48"
        >
          <header className="flex items-center justify-between gap-3 bg-[#1c1608] px-4 py-3 text-[#f8e7a8]">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 via-fuchsia-500 to-amber-400 text-white"><BotMessageSquare className="h-5 w-5" /></span>
              <p className="truncate font-semibold">{c('title')}</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="rounded-full p-1.5 hover:bg-white/10" aria-label={t('common.close')}>
              <X className="h-5 w-5" />
            </button>
          </header>
          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 py-4">
            {lines.map((line) => (
              <div key={line.id} className={cn('flex', line.from === 'me' ? 'justify-end' : 'justify-start')}>
                <div className={cn(
                  'max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-6',
                  line.from === 'me' ? 'rounded-ee-md bg-[#e6b422] text-[#1c1608]' : 'rounded-es-md bg-[#f4ecd6] text-[#1c1608]',
                )}>
                  {line.body}
                </div>
              </div>
            ))}
            {busy ? <div className="w-16 rounded-2xl bg-[#f4ecd6] px-3.5 py-2 text-center text-sm">…</div> : null}
            {options.length ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {options.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    disabled={busy}
                    onClick={option.run}
                    className="rounded-2xl border border-[#d9c48a] bg-white px-3 py-1.5 text-start text-sm font-medium text-[#1c1608] transition hover:border-[#e6b422] hover:bg-[#fff6dc] disabled:opacity-50"
                  >
                    <span className="block">{option.label}</span>
                    {option.hint ? <span className="block text-xs font-normal text-[#6b5a2c]">{option.hint}</span> : null}
                  </button>
                ))}
              </div>
            ) : null}
            <div ref={end} />
          </div>
          {field ? (
            <form onSubmit={submitField} className="flex items-center gap-2 border-t border-[#e6d7a8] bg-white px-3 py-2.5">
              <input
                key={field}
                autoFocus
                type={field === 'dob' ? 'date' : field === 'phone' ? 'tel' : 'text'}
                inputMode={field === 'phone' ? 'tel' : undefined}
                autoComplete={field === 'name' ? 'name' : field === 'phone' ? 'tel' : 'bday'}
                max={field === 'dob' ? clinicTodayIso(clinic.timezone) : undefined}
                dir={field === 'phone' ? 'ltr' : 'auto'}
                value={text}
                onChange={(event) => setText(event.target.value)}
                aria-label={c(`field.${field}`)}
                className="min-w-0 flex-1 rounded-full border border-[#e6d7a8] px-4 py-2 text-sm outline-none focus:border-[#e6b422]"
              />
              <button type="submit" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e6b422] text-[#1c1608]" aria-label={c('send')}>
                <Send className="h-4 w-4 rtl:-scale-x-100" />
              </button>
            </form>
          ) : null}
        </section>
      ) : null}
    </>
  )
}
