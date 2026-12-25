import { Brain, CalendarCheck, ChevronDown, ChevronLeft, ChevronRight, Heart, HeartHandshake, Mail, MapPin, Menu, Phone, Search, ShieldCheck, Star, Stethoscope, Users, X } from 'lucide-react'
import { useEffect, useRef, useState, type FocusEvent, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { BrandMark } from '../../../components/brand/BrandMark.tsx'
import { LanguageSwitcher } from '../../../components/shared/LanguageSwitcher.tsx'
import { LegalLinks } from '../../legal/LegalPage.tsx'
import type { ClinicService, Specialty } from '../../../types/catalog.types.ts'
import type { Clinic } from '../../../types/clinic.types.ts'
import type { Doctor } from '../../../types/doctor.types.ts'
import { contentText } from '../../../utils/content.ts'
import { formatAgo, formatDate } from '../../../utils/formatDate.ts'
import { googleReviews, vezeetaReviews, type HamzaReview } from './hamza-reviews.ts'
import { ScreenersSection } from '../screeners/ScreenersSection.tsx'
import type { SiteScreeningInput } from '../../../types/screening.types.ts'
import { HamzaBookingChat } from './HamzaBookingChat.tsx'
import { HamzaTestPicker } from './HamzaTestPicker.tsx'
import { HamzaJoinTeam } from './HamzaJoinTeam.tsx'
import { isTest } from '../../../utils/service-kind.ts'
import { fullName } from '../../../utils/people.ts'
import { foldText } from '../../../utils/search-text.ts'

/** The clinic's own staff, shown under the clinicians. */
const clinicStaff = [
  { id: 'mirna', photo: '/team/mirna-khaled.jpg', frame: 'object-[center_20%]' },
  { id: 'mahmoud', photo: '/team/mahmoud-elnahhas.jpg', frame: 'object-top' },
  { id: 'adel', photo: '/team/adel-farag.jpg', frame: 'object-top' },
] as const

/** Where the site sends someone in crisis outside the clinic's hours. */
const EMERGENCY_HOSPITAL = { phone: '01066649149', map: 'https://maps.app.goo.gl/6joxLET6EfjRi5XA7' }

type HamzaClinicSiteProps = {
  clinic: Clinic
  specialties: Specialty[]
  doctors: Doctor[]
  services: ClinicService[]
  onBook: () => void
  onBookWithResult: (screening: SiteScreeningInput) => void
  onSpecialty: (specialtyId: string) => void
  onDoctor: (doctorId: string, specialtyId: string) => void
  onTest: (testId: string, date: string, time: string) => void
  /** Back from a test's details: the picker opens again with these. */
  testReturn?: { testId: string; date: string; time: string } | null
  onTestClose?: () => void
}

const careItems = [
  { key: 'careGeneral', icon: Stethoscope },
  { key: 'careAddiction', icon: ShieldCheck },
  { key: 'careMood', icon: Brain },
  { key: 'careChild', icon: Users },
  { key: 'careTrauma', icon: Heart },
  { key: 'careFamily', icon: HeartHandshake },
] as const

const whyItems = [
  { key: 'whyFollow', icon: ShieldCheck },
  { key: 'whyCare', icon: HeartHandshake },
  { key: 'whyEasy', icon: CalendarCheck },
] as const

const steps = ['stepChoose', 'stepTime', 'stepVisit'] as const
const faqs = ['faqBook', 'faqCancel', 'faqOther', 'faqPrivacy', 'faqVisit', 'faqEmergency'] as const

// Used only until the clinic fills its own phone and address in settings.
const fallbackLine = '01553558202'
const fallbackPlace = '١٦ شارع الإسكندر الأكبر، الأزاريطة، الإسكندرية'
const mapPin = '31.2045592,29.9066677'
const mapEmbed = `https://maps.google.com/maps?q=${mapPin}&hl=ar&z=19&output=embed`
const mapHref = 'https://www.google.com/maps/place/%D8%B9%D9%8A%D8%A7%D8%AF%D8%A9+%D8%AF%D9%83%D8%AA%D9%88%D8%B1+%D9%85%D8%AD%D9%85%D8%AF+%D8%AD%D9%85%D8%B2%D8%A9+-+%D8%A7%D8%B3%D8%AA%D8%B4%D8%A7%D8%B1%D9%8A+%D8%A7%D9%84%D8%B7%D8%A8+%D8%A7%D9%84%D9%86%D9%81%D8%B3%D9%8A+%D9%88%D8%B9%D9%84%D8%A7%D8%AC+%D8%A7%D9%84%D8%A7%D8%AF%D9%85%D8%A7%D9%86%E2%80%AD/@31.2045592,29.9040928,17z/data=!3m1!4b1!4m6!3m5!1s0x14f5c36d6fcb41b5:0x551bd4cf512aee43!8m2!3d31.2045592!4d29.9066677!16s%2Fg%2F11kc2sjcfb'

const profileCertificates: Record<string, readonly { src: string; label: string }[]> = {
  sara: [
    { src: '/team/sara-yosry-master.jpg', label: 'masterCertificate' },
    { src: '/team/sara-yosry-bachelor.jpg', label: 'bachelorCertificate' },
  ],
}

const teamProfiles = [
  { id: 'hamza', photo: '/team/mohamed-hamza.jpg', frame: 'object-[center_18%]', match: /حمزة|حمزه|hamza/i },
  { id: 'aya', photo: '/team/aya-elargawy.jpg', frame: 'object-[center_22%]', match: /\baya\b|آية|اية|عرجاو|ارجاو|عرجا|ارجا|argaw|ergaw|elargaw|elergaw/i },
  { id: 'sara', photo: '/team/sara-yosry-v2.jpg', frame: 'object-top', match: /\bsara\b|\bsarah\b|سارة|ساره|يسري|yosry|yousry|yosri|yousri/i },
  { id: 'abdelrahman', photo: '/team/abdelrahman-alawy.jpg', frame: 'object-top', match: /abd[ae]?l?rahman|abderahman|عبدالرحمن|عبد الرحمن|علوي|alawy|olwy|elwy|allawy|elawi/i },
  { id: 'radwa', photo: '/team/radwa-sameh-v2.jpg', frame: 'object-[center_28%]', match: /رضو|radwa|sameh|samah/i },
  { id: 'eman', photo: '/team/eman-nashaat.jpg', frame: 'object-[center_12%]', match: /\beman\b|إيمان|ايمان|نشأت|نشات|nashaat|nashat|nash2at/i },
  { id: 'omnya', photo: '/team/omnya-zain-v2.jpg', frame: 'object-top', match: /omn[iy]a|أمنية|امنية|امنيه|أمنيه/i },
] as const

/** The clinician's photo, or their initial on the dark card until a photo is added. */
function ProfilePhoto({ photo, frame, name }: { photo: string; frame: string; name: string }) {
  if (photo) return <img src={photo} alt="" className={`h-full w-full object-cover ${frame}`} />
  return (
    <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_50%_35%,#3a2d0f,#1c1608_70%)]" aria-hidden>
      <span className="pb-16 text-8xl font-semibold text-[#e6b422]/80">{name.trim().charAt(0)}</span>
    </div>
  )
}

function doctorName(doctor: Pick<Doctor, 'firstName' | 'lastName' | 'bio'>) {
  return `${doctor.firstName} ${doctor.lastName} ${doctor.bio ?? ''}`
}

const railCard = 'card-float w-[min(86vw,26rem)] shrink-0 snap-start'
const reviewStars = [0, 1, 2, 3, 4]
const reviewFrame = 'rounded-[2.6rem] border-[3px] border-[#e6b422] shadow-[0_28px_60px_-30px_rgba(28,22,8,0.9)]'

function ReviewStars() {
  return (
    <span className="flex gap-0.5 text-[#f5c518]" aria-hidden>
      {reviewStars.map((star) => (
        <Star key={star} className="h-5 w-5 fill-current" strokeWidth={1.25} />
      ))}
    </span>
  )
}

function ReviewQuote({ text }: { text: string }) {
  return (
    <p dir="auto" className="min-h-0 flex-1 overflow-y-auto py-5 text-center text-[19px] leading-8 text-[#6d6d6d] [scrollbar-width:thin] before:content-['“']">
      {`${text}\u2060\u201D`}
    </p>
  )
}

function VezeetaReview({ review, overall, language }: { review: HamzaReview; overall: string; language: string }) {
  return (
    <>
      <div className="flex items-center justify-start gap-2">
        <ReviewStars />
        <span className="text-[17px] font-medium text-[#5f5f5f]">{overall}</span>
      </div>
      <ReviewQuote text={review.text} />
      <p className="flex items-baseline justify-start gap-2 text-[17px] text-[#6d6d6d]">
        <span className="font-bold text-[#3a3a3a]">{review.name}</span>
        <span>{formatDate(review.date, language)}</span>
      </p>
    </>
  )
}

function GoogleReview({ review, language, countLabel, editedLabel }: { review: HamzaReview; language: string; countLabel: string; editedLabel: string }) {
  return (
    <>
      <div className="flex items-center justify-start gap-3">
        <span
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#5f6368] text-2xl text-white"
          style={{ backgroundColor: review.color }}
        >
          {review.name.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[19px] font-medium text-[#202124]">{review.name}</p>
          <p className="text-[16px] text-[#70757a]">{countLabel}</p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-start gap-3">
        <ReviewStars />
        <span className="text-[16px] text-[#70757a]">{`${editedLabel} ${formatAgo(review.date, language)}`.trim()}</span>
      </div>
      <p dir="auto" className="min-h-0 flex-1 overflow-y-auto py-4 text-start text-[19px] leading-8 text-[#202124] [scrollbar-width:thin]">
        {review.text}
      </p>
      {review.likes ? (
        <p className="flex items-center justify-start gap-2 text-[17px] text-[#202124]">
          <Heart className="h-6 w-6 fill-[#ea4335] text-[#ea4335]" aria-hidden />
          {review.likes}
        </p>
      ) : null}
    </>
  )
}

function ReviewCarousel({
  reviews,
  renderReview,
  previousLabel,
  nextLabel,
}: {
  reviews: HamzaReview[]
  renderReview: (review: HamzaReview) => ReactNode
  previousLabel: string
  nextLabel: string
}) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const count = reviews.length
  const review = reviews[index]

  useEffect(() => {
    if (paused || count < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % count)
    }, 4800)
    return () => window.clearInterval(timer)
  }, [paused, count, index])

  if (!review) return null

  function step(delta: number) {
    setIndex((current) => (current + delta + count) % count)
  }

  function release(event: FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false)
  }

  return (
    <div
      className="relative mx-auto mt-6 max-w-3xl px-14 sm:px-16"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={release}
    >
      <button
        type="button"
        aria-label={previousLabel}
        onClick={() => step(-1)}
        className={`absolute left-0 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center bg-[#fffdf8] text-[#1c1608] transition hover:bg-[#e6b422] ${reviewFrame}`}
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <div className="card-float">
        <article
          key={review.id}
          dir="rtl"
          aria-live="polite"
          className={`fade-in flex h-96 flex-col overflow-hidden bg-white px-6 py-7 sm:h-[26rem] sm:px-10 sm:py-8 ${reviewFrame}`}
        >
          {renderReview(review)}
        </article>
      </div>
      <button
        type="button"
        aria-label={nextLabel}
        onClick={() => step(1)}
        className={`absolute right-0 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center bg-[#fffdf8] text-[#1c1608] transition hover:bg-[#e6b422] ${reviewFrame}`}
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  )
}

function useHamzaDocument(name: string) {
  useEffect(() => {
    const previousTitle = document.title
    document.title = name
    // The page is ready: the logo loading screen from index.html can fade out.
    window.dispatchEvent(new Event('hamza-ready'))
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    const previousHref = icon?.getAttribute('href')
    const previousType = icon?.getAttribute('type')
    if (icon) {
      icon.type = 'image/png'
      icon.href = '/brand/hamza-mark.png'
    }
    return () => {
      document.title = previousTitle
      if (icon) {
        if (previousType) icon.type = previousType
        if (previousHref) icon.href = previousHref
      }
    }
  }, [name])
}

function GoldRule() {
  return (
    <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2" aria-hidden>
      <span className="h-px flex-1 bg-[#e6d7a8]" />
      <span className="h-2.5 w-2.5 rounded-[4px] border border-[#c49216] shadow-[0_0_0_3px_rgba(230,180,34,0.28)]" />
      <span className="h-px flex-1 bg-[#e6d7a8]" />
    </div>
  )
}

export function HamzaFlowHeader({ clinicName, onHome, onBack }: { clinicName: string; onHome: () => void; onBack: () => void }) {
  const { t } = useTranslation()
  useHamzaDocument(clinicName)
  return (
    <header className="sticky top-0 z-30 border-b border-[#f3e6c0] bg-[#fbf6ea]/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <button type="button" onClick={onHome} className="flex min-w-0 items-center gap-3 text-start">
          <img src="/brand/hamza-mark.png" alt="" className="h-16 w-16 shrink-0 object-contain" />
          <span className="hamza-name truncate text-xl font-semibold text-[#1c1608] sm:text-2xl">{clinicName}</span>
        </button>
        <div className="flex shrink-0 items-center gap-2">
          <LanguageSwitcher className="h-9 px-2 [&_span]:hidden sm:[&_span]:inline" />
          <button type="button" onClick={onBack} className="rounded-full border border-[#e6d7a8] px-4 py-2 text-sm font-semibold text-[#1c1608] transition hover:border-[#e6b422]">
            {t('common.back')}
          </button>
        </div>
      </div>
    </header>
  )
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path fill="currentColor" d="M12.04 2C6.58 2 2.15 6.4 2.15 11.83c0 1.74.46 3.44 1.34 4.94L2 22l5.39-1.4a10.1 10.1 0 0 0 4.65 1.12h.01c5.46 0 9.89-4.4 9.89-9.83C21.94 6.4 17.5 2 12.04 2zm5.76 13.85c-.24.68-1.4 1.3-1.94 1.38-.5.08-1.12.11-1.81-.11-.42-.14-.95-.31-1.64-.6-2.88-1.24-4.76-4.14-4.9-4.33-.14-.19-1.16-1.54-1.16-2.94s.73-2.08 1-2.37c.24-.27.64-.39.86-.39.1 0 .2 0 .28.01.24.01.36-.04.55.42.24.58.82 2 .89 2.14.07.15.12.32.02.51-.1.19-.14.31-.28.48-.14.17-.29.37-.42.5-.14.13-.28.28-.12.54.16.26.7 1.15 1.5 1.86 1.03.92 1.9 1.2 2.16 1.34.26.13.42.11.57-.07.16-.18.66-.77.84-1.03.18-.26.35-.22.58-.13.24.08 1.5.71 1.76.84.26.13.43.19.49.3.07.1.07.62-.17 1.3z" />
    </svg>
  )
}

function CardRail({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = ref.current
    if (!node || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const rtl = getComputedStyle(node).direction === 'rtl'
    let mode: 'normal' | 'negative' | 'reverse' | '' = ''
    const measure = () => Math.max(0, node.scrollWidth - node.clientWidth)
    const detect = () => {
      if (mode) return true
      const max = measure()
      if (max <= 8) return false
      if (!rtl) {
        mode = 'normal'
        return true
      }
      const initial = node.scrollLeft
      node.scrollLeft = initial === 0 ? 1 : initial - 1
      const after = node.scrollLeft
      node.scrollLeft = initial
      if (after < 0 || (initial === 0 && after === 0)) mode = 'negative'
      else if (initial > 0) mode = 'reverse'
      else mode = 'normal'
      return true
    }
    const read = () => {
      const max = measure()
      const raw = node.scrollLeft
      const pos = mode === 'negative' ? -raw : mode === 'reverse' ? max - raw : raw
      return { max, pos: Math.min(max, Math.max(0, pos)) }
    }
    const write = (pos: number) => {
      const max = measure()
      const next = Math.min(max, Math.max(0, pos))
      node.scrollLeft = mode === 'negative' ? -next : mode === 'reverse' ? max - next : next
    }
    let paused = false
    let gliding = false
    let resumeTimer = 0
    let frame = 0
    const glide = (target: number) => {
      const from = read().pos
      const start = performance.now()
      gliding = true
      node.style.scrollSnapType = 'none'
      const run = (now: number) => {
        if (paused) {
          gliding = false
          node.style.scrollSnapType = ''
          return
        }
        const t = Math.min(1, (now - start) / 700)
        const eased = 1 - (1 - t) ** 3
        write(from + (target - from) * eased)
        if (t < 1) frame = requestAnimationFrame(run)
        else {
          gliding = false
          node.style.scrollSnapType = ''
        }
      }
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(run)
    }
    const step = () => {
      if (paused || gliding || !detect()) return
      const card = node.querySelector<HTMLElement>(':scope > *')
      const amount = (card?.offsetWidth ?? 280) + 16
      const { max, pos } = read()
      if (max <= 8) return
      glide(pos >= max - 8 ? 0 : Math.min(pos + amount, max))
    }
    const timer = window.setInterval(step, 3200)
    const hold = () => {
      paused = true
      gliding = false
      cancelAnimationFrame(frame)
      node.style.scrollSnapType = ''
      window.clearTimeout(resumeTimer)
    }
    const release = () => {
      window.clearTimeout(resumeTimer)
      resumeTimer = window.setTimeout(() => { paused = false }, 6000)
    }
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    node.addEventListener('pointerdown', hold)
    node.addEventListener('pointerup', release)
    node.addEventListener('pointercancel', release)
    node.addEventListener('wheel', hold, { passive: true })
    if (finePointer) {
      node.addEventListener('mouseenter', hold)
      node.addEventListener('mouseleave', release)
    }
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(resumeTimer)
      cancelAnimationFrame(frame)
      node.style.scrollSnapType = ''
      node.removeEventListener('pointerdown', hold)
      node.removeEventListener('pointerup', release)
      node.removeEventListener('pointercancel', release)
      node.removeEventListener('wheel', hold)
      if (finePointer) {
        node.removeEventListener('mouseenter', hold)
        node.removeEventListener('mouseleave', release)
      }
    }
  }, [])
  return (
    <div ref={ref} className="mt-8 flex snap-x snap-proximity gap-4 overflow-x-auto py-3 pe-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {children}
    </div>
  )
}

type TeamProfileDetails = {
  id: string
  role: string
  name: string
  focusIntro: string
  focus: string[]
  experience: string[]
  qualifications: string[]
  courses: string[]
}

function TeamProfileCard({ profile, copy }: { profile: TeamProfileDetails; copy: (key: string) => string }) {
  return (
    <div id={`profile-${profile.id}`} className="mt-6 scroll-mt-24 rounded-[1.75rem] border border-[#e6d7a8] bg-[#fffdf8]/85 p-6">
      <p className="text-sm font-medium text-[#a67c12]">{profile.role}</p>
      <h3 className="mt-1 text-2xl font-semibold text-[#1c1608]">{profile.name}</h3>
      {profile.focus.length > 0 ? (
        <div className="mt-4">
          <p className="text-sm text-[#5c4a28]">{profile.focusIntro}</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {profile.focus.map((item) => (
              <li key={item} className="rounded-full bg-[#fbf6ea] px-3 py-1 text-xs font-medium text-[#8a6914] ring-1 ring-[#e6d7a8]">
                {item}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="mt-6 grid gap-6">
        {([
          [copy('experienceTitle'), profile.experience],
          [copy('qualificationsTitle'), profile.qualifications],
          [copy('coursesTitle'), profile.courses],
        ] as Array<[string, string[]]>).filter(([, items]) => items.length > 0).map(([title, items]) => (
          <div key={title}>
            <h4 className="text-sm font-semibold text-[#1c1608]">{title}</h4>
            <ul className="mt-2 space-y-1.5">
              {items.map((item) => (
                <li key={item} className="flex gap-2 text-sm leading-relaxed text-[#5c4a28]">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#e6b422]" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ))}
        {(profileCertificates[profile.id] ?? []).length > 0 ? (
          <div>
            <h4 className="text-sm font-semibold text-[#1c1608]">{copy('certificatesTitle')}</h4>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {profileCertificates[profile.id].map((item) => (
                <a key={item.src} href={item.src} target="_blank" rel="noreferrer" className="overflow-hidden rounded-2xl border border-[#e6d7a8] bg-[#fffdf8]">
                  <img src={item.src} alt="" className="h-80 w-full object-contain object-top" />
                  <span className="block px-3 py-2 text-xs font-medium text-[#5c4a28]">{copy(item.label)}</span>
                </a>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function HamzaClinicSite({
  clinic,
  specialties,
  doctors,
  services,
  onBook,
  onBookWithResult,
  onDoctor,
  onTest,
  testReturn = null,
  onTestClose,
}: HamzaClinicSiteProps) {
  const { t, i18n } = useTranslation()
  const copy = (key: string, options: Record<string, unknown> = {}) => t(`booking.hamza.${key}`, options)
  const whatsappHref = `https://wa.me/201553558202?text=${encodeURIComponent(copy('whatsappMessage'))}`
  useHamzaDocument(clinic.name)
  // The address and phone the clinic keeps in its settings.
  const clinicPlace = clinic.address?.trim() || fallbackPlace
  const clinicLine = clinic.phone?.trim() || fallbackLine
  const [menuOpen, setMenuOpen] = useState(false)
  const [testOpen, setTestOpen] = useState(Boolean(testReturn))
  const tests = services.filter((item) => item.active && isTest(item))
  const [section, setSection] = useState('#top')
  const [openProfile, setOpenProfile] = useState('')
  const [query, setQuery] = useState('')
  const [specialtyId, setSpecialtyId] = useState('')
  const [specialtyOpen, setSpecialtyOpen] = useState(false)
  const [applied, setApplied] = useState({ query: '', specialtyId: '' })
  const specialtyMenu = useRef<HTMLDivElement>(null)

  const activeSpecialties = specialties.filter((item) => item.active)
  const activeDoctors = doctors.filter((item) => item.status === 'active')

  useEffect(() => {
    const ids = ['top', 'care', 'specialties', 'team', 'tests', 'about', 'reviews', 'contact']
    const nodes = ids.map((id) => document.getElementById(id)).filter((node): node is HTMLElement => Boolean(node))
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
      const current = visible[0]
      if (current) setSection(`#${current.target.id}`)
    }, { rootMargin: '-80px 0px -55% 0px', threshold: [0.1, 0.25] })
    nodes.forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [activeSpecialties.length])
  // Opening a profile brings its full CV into view.
  useEffect(() => {
    if (!openProfile) return
    const frame = requestAnimationFrame(() => {
      document.getElementById(`profile-${openProfile}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
    return () => cancelAnimationFrame(frame)
  }, [openProfile])

  function openDoctor(doctor: Doctor) {
    const ids = [...new Set([doctor.specialtyId, ...doctor.specialtyIds].filter(Boolean))]
    const offers = (id: string) => services.some((item) => item.active && item.specialtyId === id && doctor.serviceIds.includes(item.id))
    const chosen = applied.specialtyId && ids.includes(applied.specialtyId) && offers(applied.specialtyId)
      ? applied.specialtyId
      : ids.find(offers) || ids[0] || ''
    if (!chosen) {
      onBook()
      return
    }
    onDoctor(doctor.id, chosen)
  }

  function search(event: FormEvent) {
    event.preventDefault()
    setApplied({ query, specialtyId })
    setMenuOpen(false)
    setSpecialtyOpen(false)
    document.getElementById('team')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  useEffect(() => {
    if (!specialtyOpen) return
    const close = (event: PointerEvent) => {
      if (!specialtyMenu.current?.contains(event.target as Node)) setSpecialtyOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [specialtyOpen])

  function clearSearch() {
    setQuery('')
    setSpecialtyId('')
    setApplied({ query: '', specialtyId: '' })
  }

  const links = [
    { href: '#top', label: copy('navHome') },
    { href: '#care', label: copy('navCare') },
    { href: '#team', label: copy('navTeam') },
    { href: '#tests', label: copy('navTests') },
    { href: '#about', label: copy('navAbout') },
    { href: '#reviews', label: copy('navReviews') },
    { href: '#specialties', label: copy('navSpecialties') },
    { href: '#contact', label: copy('navContact') },
  ]

  const filtered = Boolean(applied.query.trim() || applied.specialtyId)
  const textList = (key: string) => {
    const value = t(`booking.hamza.${key}`, { returnObjects: true })
    return Array.isArray(value) ? value.map(String) : []
  }
  // Every field the team works in, once each: "اضطرابات القلق" and "القلق" are the same field.
  // The fuller wording of a field wins, e.g. ADHD "for adults and children" over "for adults".
  const fieldKey = (item: string) => item
    .replace(/^(اضطرابات|اضطراب)\s+/, '')
    .replace(/\s+(للبالغين|للكبار والأطفال|للكبار)$/, '')
    .replace(/\s+disorders?$/i, '')
    .replace(/\s+(in|for) (adults|adults and children|children and adults)$/i, '')
    .replace(/^adult attention-deficit\/hyperactivity$/i, 'adhd')
    .trim()
    .toLowerCase()
  const fields = new Map<string, string>()
  for (const item of teamProfiles.flatMap((profile) => textList(`profiles.${profile.id}.focus`))) {
    const known = fields.get(fieldKey(item))
    if (!known || item.length > known.length) fields.set(fieldKey(item), item)
  }
  const allFocus = [...fields.values()]
  const needle = foldText(applied.query)
  const profiles = teamProfiles.map((profile) => {
    const field = (name: string) => copy(`profiles.${profile.id}.${name}`)
    const experience = textList(`profiles.${profile.id}.experience`)
    const qualifications = textList(`profiles.${profile.id}.qualifications`)
    const courses = textList(`profiles.${profile.id}.courses`)
    const focus = textList(`profiles.${profile.id}.focus`)
    // The lines under the main photo card; the first qualification and post otherwise.
    const cardLines = textList(`profiles.${profile.id}.card`)
    const doctor = activeDoctors.find((item) => profile.match.test(doctorName(item)))
    const profileText = [field('name'), field('search'), field('role'), field('focusIntro'), ...experience, ...qualifications, ...courses, ...focus].join(' ')
    const matchesSpecialty = !applied.specialtyId
      || Boolean(doctor && (doctor.specialtyId === applied.specialtyId || doctor.specialtyIds.includes(applied.specialtyId)))
    return {
      ...profile,
      name: field('name'),
      role: field('role'),
      focusIntro: field('focusIntro'),
      experience,
      qualifications,
      courses,
      focus,
      cardLines,
      doctor,
      visible: (!needle || foldText(profileText).includes(needle)) && matchesSpecialty,
    }
  })
  const visibleProfiles = profiles.filter((profile) => profile.visible)
  const specialtyChoices = [
    { id: '', name: copy('searchAll') },
    ...activeSpecialties.map((item) => ({ id: item.id, name: contentText(t, item.nameKey, item.name) })),
  ]

  return (
    <div className="hamza-site min-h-screen scroll-smooth pb-24 text-[#1c1608] lg:pb-0" style={{ colorScheme: 'light' }}>
      <header className="sticky top-0 z-30 border-b border-[#f3e6c0] bg-[#fbf6ea]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2 sm:px-4">
          <a href="#top" className="flex min-w-0 items-center gap-2">
            <img src="/brand/hamza-mark.png" alt="" className="h-11 w-11 shrink-0 object-contain" />
            <span className="hamza-name truncate text-sm font-semibold text-[#1c1608] sm:text-base">
              {clinic.name}
              <span className="pulse-dot ms-2 inline-block h-2 w-2 rounded-full bg-[#e6b422] align-middle" aria-hidden />
            </span>
          </a>
          <nav className="hidden items-center gap-3 whitespace-nowrap lg:flex" aria-label={copy('menu')}>
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className={section === link.href
                  ? 'relative text-xs font-semibold text-[#a67c12] after:absolute after:inset-x-0 after:-bottom-1 after:h-0.5 after:rounded-full after:bg-[#e6b422]'
                  : 'text-xs font-medium text-[#5c4a28] transition hover:text-[#a67c12]'}
                aria-current={section === link.href ? 'true' : undefined}
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-1.5">
            <LanguageSwitcher className="h-8 px-2 text-xs [&_span]:hidden sm:[&_span]:inline" />
            <a href="#team" className="hidden rounded-full bg-[#e6b422] px-3 py-1.5 text-xs font-semibold text-[#1c1608] transition hover:bg-[#f0cc4e] sm:inline-flex">
              {copy('bookNow')}
            </a>
            {tests.length > 0 ? (
              <button type="button" onClick={() => setTestOpen(true)} className="whitespace-nowrap rounded-full border border-[#e6b422] px-2 py-1.5 text-[11px] font-semibold text-[#1c1608] transition hover:bg-[#f3e6c0] sm:px-3 sm:text-xs">
                {copy('bookTest')}
              </button>
            ) : null}
            <button
              type="button"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#e6d7a8] text-[#1c1608] lg:hidden"
              aria-expanded={menuOpen}
              aria-label={copy('menu')}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
        {menuOpen ? (
          <div className="border-t border-[#f3e6c0] px-4 py-3 lg:hidden">
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className={section === link.href
                  ? 'block border-s-2 border-[#e6b422] py-2 ps-3 text-sm font-semibold text-[#a67c12]'
                  : 'block py-2 text-sm font-medium text-[#3d3118]'}
                aria-current={section === link.href ? 'true' : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {link.label}
              </a>
            ))}
            <a href="#team" className="mt-2 inline-flex rounded-full bg-[#e6b422] px-4 py-2 text-sm font-semibold text-[#1c1608]" onClick={() => setMenuOpen(false)}>
              {copy('bookNow')}
            </a>
          </div>
        ) : null}
      </header>
      <HamzaTestPicker clinic={clinic} tests={tests} open={testOpen} onClose={() => { setTestOpen(false); onTestClose?.() }} onPick={onTest} initial={testReturn} />

      <main>
        <section id="top" className="relative scroll-mt-24 overflow-hidden bg-[#1c1608] text-white">
          {/* The doctor sits on the photo's left; the words go on the quiet wall to its right. */}
          <div className="relative lg:absolute lg:inset-0">
            <img
              src="/brand/hamza-hero.jpg"
              alt=""
              fetchPriority="high"
              className="aspect-[4/3] w-full object-cover object-[22%_center] sm:aspect-[16/9] lg:aspect-auto lg:h-full lg:object-[center_30%]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1c1608] via-[#1c1608]/10 via-35% to-transparent lg:bg-gradient-to-l lg:from-[#1c1608]/95 lg:from-25% lg:via-[#1c1608]/70 lg:via-45% lg:to-transparent lg:to-70%" aria-hidden />
          </div>
          <div className="page-enter relative z-10 mx-auto flex max-w-6xl px-4 pb-24 pt-2 sm:pb-28 lg:min-h-[40rem] lg:items-center lg:py-28">
            <div className="max-w-xl lg:ml-auto lg:max-w-[30rem]">
              <p className="flex items-center gap-3 text-sm font-semibold tracking-wide text-[#e6b422]">
                <span className="h-px w-10 bg-[#e6b422]" aria-hidden />
                {copy('eyebrow')}
              </p>
              <h1 className="mt-5 text-4xl font-semibold leading-[1.25] sm:text-5xl">
                {copy('heroLead')}
                <span className="mt-1 block text-[#e6b422]">{clinic.name}</span>
                <span className="mt-1 block text-white/90">{copy('heroOnline')} {copy('heroNow')}</span>
              </h1>
              <p className="mt-6 text-base leading-loose text-white/75">
                {copy('heroBody')}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#team" className="rounded-full bg-[#e6b422] px-5 py-2.5 text-sm font-semibold text-[#1c1608] transition hover:bg-[#f0cc4e]">
                  {copy('bookNow')}
                </a>
                <a href={`tel:${clinicLine}`} className="inline-flex items-center gap-2 rounded-full border border-[#e6b422]/50 px-5 py-2.5 text-sm font-semibold text-[#f8e7a8] transition hover:border-[#e6b422]">
                  <Phone className="h-4 w-4" aria-hidden />
                  {copy('callClinic')}
                </a>
                <a href={whatsappHref} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full border border-[#e6b422]/50 px-5 py-2.5 text-sm font-semibold text-[#f8e7a8] transition hover:border-[#e6b422]">
                  <WhatsAppIcon className="h-4 w-4" />
                  {copy('whatsapp')}
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Search: a bar resting on the photo's lower edge. */}
        <div className="relative z-20 mx-auto -mt-14 max-w-4xl px-4">
              <form onSubmit={search} className="rounded-[1.75rem] bg-[#fbf6ea] p-3 text-[#1c1608] shadow-[0_24px_60px_-30px_rgba(28,22,8,0.8)] ring-1 ring-[#e6d7a8] sm:flex sm:items-center sm:gap-2 sm:rounded-full">
                <label className="flex items-center gap-2 px-3 py-2 sm:flex-1">
                  <Search className="h-4 w-4 shrink-0 text-[#a67c12]" aria-hidden />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={copy('searchPlaceholder')}
                    className="w-full bg-transparent text-sm text-[#1c1608] outline-none placeholder:text-[#8a7350]"
                  />
                </label>
                <div ref={specialtyMenu} className="relative border-t border-[#f3e6c0] sm:w-60 sm:border-s sm:border-t-0">
                  <button
                    type="button"
                    aria-label={copy('searchSpecialty')}
                    aria-expanded={specialtyOpen}
                    aria-haspopup="listbox"
                    onClick={() => setSpecialtyOpen((open) => !open)}
                    className="flex w-full items-center gap-2 px-3 py-2 text-start"
                  >
                    <Stethoscope className="h-4 w-4 shrink-0 text-[#a67c12]" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-sm text-[#1c1608]">
                      {specialtyChoices.find((item) => item.id === specialtyId)?.name}
                    </span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-[#a67c12] transition ${specialtyOpen ? 'rotate-180' : ''}`} aria-hidden />
                  </button>
                  {specialtyOpen ? (
                    <ul role="listbox" aria-label={copy('searchSpecialty')} className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-[#e6d7a8] bg-[#fffdf8] shadow-lg">
                      {specialtyChoices.map((item) => (
                        <li key={item.id || 'all'}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={item.id === specialtyId}
                            onClick={() => {
                              setSpecialtyId(item.id)
                              setSpecialtyOpen(false)
                            }}
                            className={item.id === specialtyId
                              ? 'block w-full bg-[#e6b422] px-3 py-2 text-start text-sm font-semibold text-[#1c1608]'
                              : 'block w-full px-3 py-2 text-start text-sm text-[#1c1608] hover:bg-[#fbf6ea]'}
                          >
                            {item.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <button type="submit" className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-[#1c1608] py-3 text-sm font-semibold text-[#f8e7a8] transition hover:bg-[#3a2c12] sm:mt-0 sm:w-auto sm:px-7">
                  <Search className="h-4 w-4" aria-hidden />
                  {copy('search')}
                </button>
              </form>
        </div>

        {clinic.type === 'mental-health' ? (
          <section className="mx-auto max-w-6xl px-4 py-6">
            <div className="rounded-[1.75rem] border border-[#e6d7a8] bg-[#fffdf8]/70 px-4 py-3 text-sm text-[#3d3118]">
              <p className="font-semibold">{t('booking.mentalHealth.crisis.title')}</p>
              <p className="mt-1 leading-relaxed">{t('booking.mentalHealth.crisis.body')}</p>
              {clinicLine ? (
                <a href={`tel:${clinicLine}`} className="mt-2 inline-flex items-center gap-1.5 font-medium text-[#8a6914] underline-offset-2 hover:underline">
                  <Phone className="h-4 w-4" aria-hidden />
                  {t('booking.mentalHealth.crisis.callClinic')} <span dir="ltr">{clinicLine}</span>
                </a>
              ) : null}
              <div className="mt-3 flex flex-col gap-3 rounded-2xl border border-[#ecdcae] bg-white/80 p-3 sm:flex-row sm:items-center">
                <a
                  href={EMERGENCY_HOSPITAL.map}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={copy('emergencyHospital.map')}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#fbecc0] text-[#8a6914] transition hover:bg-[#f5dc8f]"
                >
                  <MapPin className="h-5 w-5" aria-hidden />
                </a>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-[#a67c12]">{copy('emergencyHospital.label')}</p>
                  <p className="font-semibold text-[#1c1608]">{copy('emergencyHospital.name')}</p>
                  <p className="text-[#5c4a28]">{copy('emergencyHospital.address')}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a href={`tel:${EMERGENCY_HOSPITAL.phone}`} className="inline-flex items-center gap-1.5 rounded-full bg-[#1c1608] px-4 py-2 text-xs font-semibold text-[#f8e7a8] hover:bg-[#2e2410]">
                    <Phone className="h-3.5 w-3.5" aria-hidden />
                    <span dir="ltr">{EMERGENCY_HOSPITAL.phone}</span>
                  </a>
                  <a href={EMERGENCY_HOSPITAL.map} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-[#e6b422] px-4 py-2 text-xs font-semibold text-[#8a6914] hover:bg-[#fbecc0]">
                    <MapPin className="h-3.5 w-3.5" aria-hidden />
                    {copy('emergencyHospital.map')}
                  </a>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        <GoldRule />
        <section id="tour" className="scroll-mt-24 mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-3xl font-semibold text-[#1c1608]">{copy('videoLabel')}</h2>
          <video
            autoPlay
            muted
            controls
            playsInline
            preload="metadata"
            poster="/brand/hamza-clinic-poster.jpg"
            aria-label={copy('videoLabel')}
            className="mx-auto mt-8 aspect-video w-full max-w-4xl rounded-[2.6rem] border-[3px] border-[#e6b422] bg-[#1c1608] object-cover shadow-[0_28px_60px_-30px_rgba(28,22,8,0.9)]"
          >
            <source src="/brand/hamza-clinic.mp4" type="video/mp4" />
          </video>
        </section>

        <GoldRule />
        <section id="care" className="scroll-mt-24 mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-3xl font-semibold text-[#1c1608]">{copy('careTitle')}</h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#5c4a28]">{copy('careLead')}</p>
          <CardRail>
            {careItems.map((item) => {
              const Icon = item.icon
              return (
                <article key={item.key} className={`${railCard} relative overflow-hidden rounded-[1.75rem] bg-[#fffdf8]/75 p-5 pt-6 shadow-[0_18px_40px_-30px_rgba(166,124,18,0.85)]`}>
                  <span className="absolute start-6 top-0 h-1 w-12 rounded-b-md bg-[#e6b422]" aria-hidden />
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#fbf6ea] text-[#a67c12]">
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <h3 className="mt-4 font-semibold text-[#1c1608]">{copy(`${item.key}Title`)}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#5c4a28]">{copy(`${item.key}Body`)}</p>
                </article>
              )
            })}
          </CardRail>
        </section>

        <GoldRule />
        <section id="specialties" className="scroll-mt-24 mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-3xl font-semibold text-[#1c1608]">{copy('specialtiesTitle')}</h2>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#5c4a28]">{copy('expertiseLead')}</p>
          <ul className="mt-8 flex flex-wrap gap-2.5 rounded-[1.75rem] bg-[#1c1608] p-6">
            {allFocus.map((item) => (
              <li key={item} className="rounded-full border border-[#e6b422]/40 px-4 py-1.5 text-sm text-[#f8e7a8]">{item}</li>
            ))}
          </ul>
        </section>

        <GoldRule />
        <section id="team" className="scroll-mt-24">
          <div className="mx-auto max-w-6xl px-4 py-14">
            <h2 className="text-3xl font-semibold text-[#1c1608]">{copy('teamTitle')}</h2>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#5c4a28]">{copy('teamLead')}</p>
            {visibleProfiles.length === 0 ? (
              <div className="mt-6 rounded-[1.75rem] bg-[#fffdf8]/80 px-6 py-10 text-center">
                <p className="text-sm text-[#5c4a28]">{copy('noResults')}</p>
                {filtered ? (
                  <button type="button" className="mt-4 text-sm font-semibold text-[#a67c12] hover:underline" onClick={clearSearch}>
                    {copy('clearSearch')}
                  </button>
                ) : null}
              </div>
            ) : (
              <>
                {visibleProfiles.filter((profile) => profile.id === 'hamza').map((profile) => (
                  <div key={profile.id}>
                  <article className="mx-auto mt-10 max-w-xl text-center">
                    <div className="card-float relative mx-auto aspect-[3/4] w-[min(88vw,24rem)] overflow-hidden rounded-[2.6rem] border-[3px] border-[#e6b422] bg-[#1c1608] shadow-[0_28px_60px_-30px_rgba(28,22,8,0.9)]">
                      <ProfilePhoto photo={profile.photo} frame={profile.frame} name={profile.name} />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1c1608] via-[#1c1608]/80 to-transparent px-5 pb-5 pt-20">
                        <p className="text-sm font-medium text-[#e6b422]">{profile.role}</p>
                        <h3 className="mt-1 text-3xl font-semibold text-white">{profile.name}</h3>
                      </div>
                    </div>
                    <div className="mx-auto mt-4 max-w-md space-y-2 text-sm leading-relaxed text-[#5c4a28]">
                      {profile.cardLines.length
                        ? profile.cardLines.map((line) => <p key={line}>{line}</p>)
                        : (
                          <>
                            {profile.qualifications[0] ? <p>{profile.qualifications[0]}</p> : null}
                            {profile.experience[0] ? <p>{profile.experience[0]}</p> : null}
                          </>
                        )}
                    </div>
                    <button
                      type="button"
                      onClick={() => (profile.doctor ? openDoctor(profile.doctor) : onBook())}
                      className="mx-auto mt-4 rounded-full bg-[#e6b422] px-5 py-2.5 text-sm font-semibold text-[#1c1608] transition hover:bg-[#f0cc4e]"
                    >
                      {copy('book')}
                    </button>
                    <button
                      type="button"
                      aria-expanded={openProfile === profile.id}
                      onClick={() => setOpenProfile(openProfile === profile.id ? '' : profile.id)}
                      className="mx-auto mt-3 flex items-center gap-2 text-sm font-semibold text-[#a67c12]"
                    >
                      {copy('showProfile')}
                      <ChevronDown className={`h-4 w-4 transition duration-300 ${openProfile === profile.id ? 'rotate-180' : ''}`} aria-hidden />
                    </button>
                  </article>
                  {openProfile === profile.id ? <TeamProfileCard profile={profile} copy={copy} /> : null}
                  </div>
                ))}
              {visibleProfiles.some((profile) => profile.id !== 'hamza') ? (
              <CardRail>
                {visibleProfiles.filter((profile) => profile.id !== 'hamza').map((profile) => (
                  <article key={profile.id} className="card-float w-[min(78vw,19rem)] shrink-0 snap-start">
                    <div className="relative aspect-[3/4] overflow-hidden rounded-[2.4rem] border-[3px] border-[#e6b422] bg-[#1c1608] shadow-[0_22px_50px_-28px_rgba(28,22,8,0.85)]">
                      <ProfilePhoto photo={profile.photo} frame={profile.frame} name={profile.name} />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1c1608] via-[#1c1608]/80 to-transparent px-4 pb-4 pt-16">
                        <p className="text-xs font-medium text-[#e6b422]">{profile.role}</p>
                        <h3 className="mt-1 text-xl font-semibold text-white">{profile.name}</h3>
                      </div>
                    </div>
                    <div className="mt-3 space-y-1 text-sm leading-relaxed text-[#5c4a28]">
                      {profile.qualifications[0] ? <p className="line-clamp-2">{profile.qualifications[0]}</p> : null}
                      {profile.experience[0] ? <p className="line-clamp-2">{profile.experience[0]}</p> : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => (profile.doctor ? openDoctor(profile.doctor) : onBook())}
                      className="mt-3 rounded-full bg-[#e6b422] px-4 py-2 text-sm font-semibold text-[#1c1608] transition hover:bg-[#f0cc4e]"
                    >
                      {copy('book')}
                    </button>
                    <button
                      type="button"
                      aria-expanded={openProfile === profile.id}
                      onClick={() => setOpenProfile(openProfile === profile.id ? '' : profile.id)}
                      className="mt-3 flex w-full items-center justify-between text-sm font-semibold text-[#a67c12]"
                    >
                      {copy('showProfile')}
                      <ChevronDown className={`h-4 w-4 transition duration-300 ${openProfile === profile.id ? 'rotate-180' : ''}`} aria-hidden />
                    </button>
                  </article>
                ))}
              </CardRail>
              ) : null}
              </>
            )}
            {visibleProfiles.filter((profile) => profile.id === openProfile && profile.id !== 'hamza').map((profile) => (
              <TeamProfileCard key={profile.id} profile={profile} copy={copy} />
            ))}
            {filtered ? null : (
              <div className="mt-14">
                <h3 className="text-2xl font-semibold text-[#1c1608]">{copy('staffTitle')}</h3>
                <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:max-w-3xl">
                  {clinicStaff.map((member) => (
                    <figure key={member.id} className="card-float">
                      <div className="aspect-[4/5] overflow-hidden rounded-[1.75rem] border-[3px] border-[#e6b422] bg-[#1c1608]">
                        <img src={member.photo} alt={copy(`staff.${member.id}`)} loading="lazy" className={`h-full w-full object-cover ${member.frame}`} />
                      </div>
                      <figcaption className="mt-3 text-center text-base font-semibold text-[#1c1608]">{copy(`staff.${member.id}`)}</figcaption>
                    </figure>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        <GoldRule />
        <ScreenersSection copy={copy} language={i18n.language} whatsappHref={whatsappHref} onBook={onBook} onBookWithResult={onBookWithResult} />

        <GoldRule />
        <section id="about" className="scroll-mt-24 mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-3xl font-semibold text-[#1c1608]">{copy('aboutTitle')}</h2>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#5c4a28]">{copy('aboutLead')}</p>
          <div className="mt-10 border-t border-[#e6d7a8]">
            {(['vision', 'purpose', 'visit'] as const).map((item, index) => (
              <article key={item} className="hamza-about grid gap-3 border-b border-[#e6d7a8] py-8 sm:grid-cols-[5rem_1fr] sm:gap-8">
                <span className="hamza-about-num text-4xl font-semibold text-[#e6b422]">0{index + 1}</span>
                <div>
                  <h3 className="text-2xl font-semibold text-[#1c1608]">{copy(`${item}Title`)}</h3>
                  <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#5c4a28]">{copy(`${item}Body`)}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <GoldRule />
        <section id="reviews" className="scroll-mt-24 mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-3xl font-semibold text-[#1c1608]">{copy('reviewsTitle')}</h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#5c4a28]">{copy('reviewsLead')}</p>
          <h3 className="pt-10 text-center text-xl font-semibold text-[#a67c12]">{copy('reviewsVezeeta')}</h3>
          <ReviewCarousel
            reviews={vezeetaReviews}
            renderReview={(review) => <VezeetaReview review={review} overall={copy('reviewsOverall')} language={i18n.language} />}
            previousLabel={copy('reviewsPrev')}
            nextLabel={copy('reviewsNext')}
          />
          <h3 className="pt-16 text-center text-xl font-semibold text-[#a67c12]">{copy('reviewsGoogle')}</h3>
          <ReviewCarousel
            reviews={googleReviews}
            renderReview={(review) => (
              <GoogleReview
                review={review}
                language={i18n.language}
                countLabel={review.reviews ? copy('reviewsCount', { count: review.reviews }) : ''}
                editedLabel={review.edited ? copy('reviewsEdited') : ''}
              />
            )}
            previousLabel={copy('reviewsPrev')}
            nextLabel={copy('reviewsNext')}
          />
        </section>

        <GoldRule />
        <section className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-3xl font-semibold text-[#1c1608]">{copy('whyTitle')}</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {whyItems.map((item, index) => {
              const Icon = item.icon
              const tone = [
                'bg-[#fffdf8] text-[#1c1608] ring-1 ring-[#e6d7a8]',
                'bg-[#e6b422] text-[#1c1608]',
                'bg-[#1c1608] text-white',
              ][index]
              const iconTone = [
                'bg-[#fbf6ea] text-[#a67c12]',
                'bg-[#1c1608]/10 text-[#1c1608]',
                'bg-white/10 text-[#e6b422]',
              ][index]
              const bodyTone = ['text-[#5c4a28]', 'text-[#1c1608]/80', 'text-white/75'][index]
              return (
                <article key={item.key} className={`tilt-card rounded-[1.75rem] p-6 ${tone}`}>
                  <span className={`flex h-12 w-12 items-center justify-center rounded-full ${iconTone}`}>
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <h3 className="mt-5 text-xl font-semibold">{copy(`${item.key}Title`)}</h3>
                  <p className={`mt-3 text-sm leading-relaxed ${bodyTone}`}>{copy(`${item.key}Body`)}</p>
                </article>
              )
            })}
          </div>
        </section>

        <GoldRule />
        <section className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-3xl font-semibold text-[#1c1608]">{copy('stepsTitle')}</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step} className="relative">
                <span className="relative z-10 flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#e6b422] bg-[#fbf6ea] text-lg font-semibold text-[#8a6914]">
                  {index + 1}
                </span>
                {index < steps.length - 1 ? (
                  <span className="absolute top-6 z-0 hidden h-px bg-[#e6d7a8] md:block start-12 end-0" aria-hidden />
                ) : null}
                <h3 className="mt-4 text-lg font-semibold text-[#1c1608]">{copy(`${step}Title`)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5c4a28]">{copy(`${step}Body`)}</p>
              </li>
            ))}
          </ol>
        </section>

        <GoldRule />
        <HamzaJoinTeam slug={clinic.slug} />

        <GoldRule />
        <section className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-3xl font-semibold text-[#1c1608]">{copy('faqTitle')}</h2>
          <div className="mt-8 divide-y divide-[#f3e6c0] overflow-hidden rounded-[1.75rem] border border-[#e6d7a8] bg-[#fffdf8]/80">
            {faqs.map((item) => (
              <details key={item} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium text-[#1c1608] [&::-webkit-details-marker]:hidden">
                  {copy(`${item}Q`)}
                  <ChevronDown className="h-4 w-4 shrink-0 text-[#a67c12] transition duration-300 group-open:rotate-180" aria-hidden />
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-[#5c4a28]">{copy(`${item}A`)}</p>
              </details>
            ))}
          </div>
        </section>
        <GoldRule />
      </main>

      <footer id="contact" className="scroll-mt-24 bg-[#1c1608] text-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-2">
          <div>
            <h2 className="text-lg font-semibold">{copy('contactTitle')}</h2>
            <ul className="mt-4 space-y-3 text-sm text-white/80">
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>{clinicPlace}</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0" aria-hidden />
                <a href={`tel:${clinicLine}`} dir="ltr" className="hover:underline">{clinicLine}</a>
              </li>
              {/* The clinic's landlines, next to its mobile. */}
              {['034784202', '034784203'].map((line) => (
                <li key={line} className="flex items-center gap-2">
                  <Phone className="h-4 w-4 shrink-0" aria-hidden />
                  <a href={`tel:${line}`} dir="ltr" className="hover:underline">{line}</a>
                </li>
              ))}
              {clinic.email ? (
                <li className="flex items-center gap-2">
                  <Mail className="h-4 w-4 shrink-0" aria-hidden />
                  <a href={`mailto:${clinic.email}`} className="break-all hover:underline">{clinic.email}</a>
                </li>
              ) : null}
            </ul>
          </div>
          <div className="sm:text-end">
            <img src="/brand/hamza-logo.png" alt="" className="h-40 w-auto sm:ms-auto" />
            <p className="mt-4 text-lg font-semibold">{clinic.name}</p>
            <LegalLinks className="mt-4 text-sm text-white/70" />
          </div>
        </div>
        <div className="mx-auto max-w-6xl px-4 pb-10">
          <iframe
            title={copy('mapTitle')}
            src={mapEmbed}
            className="h-72 w-full rounded-3xl border-0"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
          <a href={mapHref} target="_blank" rel="noreferrer" className="mt-3 inline-flex text-sm font-medium text-[#e6b422] hover:underline">
            {copy('openMap')}
          </a>
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 lg:pe-24">
            <div className="flex items-center gap-3">
              <img src="/brand/hamza-mark.png" alt="" className="h-12 w-12 object-contain" />
              <p className="text-xs text-white/60">{copy('rights', { year: new Date().getFullYear(), brand: t('appName') })}</p>
            </div>
            <Link to="/" className="flex items-center gap-2 text-sm font-semibold text-white">
              <BrandMark tone="light" className="h-8 w-8" />
              {t('appName')}
            </Link>
          </div>
        </div>
      </footer>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#e6d7a8] bg-[#fbf6ea]/95 px-3 py-2 backdrop-blur lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-3 gap-2">
          <a href={`tel:${clinicLine}`} className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#1c1608] px-2 py-2.5 text-sm font-semibold text-[#f8e7a8]">
            <Phone className="hidden h-4 w-4 shrink-0 min-[380px]:block" aria-hidden />
            {copy('callClinic')}
          </a>
          <a href={whatsappHref} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#e6b422] px-3 py-2.5 text-sm font-semibold text-[#1c1608]">
            <WhatsAppIcon className="h-4 w-4" />
            {copy('whatsapp')}
          </a>
          <a href="#contact" className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#e6d7a8] px-3 py-2.5 text-sm font-semibold text-[#1c1608]">
            <MapPin className="h-4 w-4" aria-hidden />
            {copy('mapShort')}
          </a>
        </div>
      </div>
      <HamzaBookingChat
        slug={clinic.slug}
        clinic={clinic}
        specialties={specialties}
        doctors={doctors}
        services={services}
        whatsappHref={whatsappHref}
        address={clinicPlace}
        phone={clinicLine}
        nameOf={(doctor) => {
          const profile = teamProfiles.find((item) => item.match.test(doctorName(doctor)))
          return profile ? copy(`profiles.${profile.id}.name`) : fullName(doctor)
        }}
      />
      <a href={whatsappHref} target="_blank" rel="noreferrer" className="fixed bottom-6 end-6 z-40 hidden h-14 w-14 items-center justify-center rounded-full bg-[#e6b422] text-[#1c1608] shadow-lg transition hover:-translate-y-0.5 lg:flex">
        <WhatsAppIcon className="h-7 w-7" />
        <span className="sr-only">{copy('whatsapp')}</span>
      </a>
    </div>
  )
}
