import { clinicSlugForHost } from '../../../config/clinic-domains.ts'
import { LegalLinks } from '../../legal/LegalPage.tsx'
import { useClinicBrand } from '../../../hooks/use-clinic-brand.ts'
import { useClinicLook } from '../../../hooks/use-clinic-look.ts'
import { clinicBrand } from '../../../utils/clinic-brand.ts'
import { clinicLook } from '../../../utils/clinic-look.ts'
import { isAxiosError } from 'axios'
import { addDays, getDay, parseISO } from 'date-fns'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { contentText } from '../../../utils/content.ts'
import { cn } from '../../../utils/cn.ts'
import { isoDate } from '../../../utils/formatDate.ts'
import { fullName } from '../../../utils/people.ts'
import { BookingConfirmation } from '../components/BookingConfirmation.tsx'
import { BookingProgress } from '../components/BookingProgress.tsx'
import { BookingSummary } from '../components/BookingSummary.tsx'
import { ClinicHeader } from '../components/ClinicHeader.tsx'
import { ClinicHero } from '../components/ClinicHero.tsx'
import { HamzaClinicSite, HamzaFlowHeader } from '../components/HamzaClinicSite.tsx'
import { DepartmentIcon } from '../components/DepartmentIcon.tsx'
import { MentalHealthLanding } from '../components/MentalHealthLanding.tsx'
import { DateSelector } from '../components/DateSelector.tsx'
import { DoctorCard } from '../components/DoctorCard.tsx'
import { PatientInformationForm } from '../components/PatientInformationForm.tsx'
import { SessionTypeSelector } from '../components/SessionTypeSelector.tsx'
import { SpecialtyCard } from '../components/SpecialtyCard.tsx'
import { TimeSlotSelector } from '../components/TimeSlotSelector.tsx'
import { WorkingHoursList } from '../components/WorkingHoursList.tsx'
import { BookingClinicTypeProvider, useBookingCopy } from '../hooks/use-booking-copy.ts'
import type { SiteScreeningInput } from '../../../types/screening.types.ts'
import { useBookingPortal, useBookingSlots, useSubmitBooking, useSubmitTestBooking } from '../hooks/use-booking-portal.ts'
import type { Department } from '../../../types/department.types.ts'
import type { Specialty } from '../../../types/catalog.types.ts'
import type { BookingPatientValues, BookingStep } from '../types/booking.types.ts'
import { EGYPT, fullPhone, nationalityText } from '../utils/countries.ts'

export function BookingPage() {
  const { clinicSlug: fromPath = '' } = useParams()
  const clinicSlug = fromPath || clinicSlugForHost()
  const query = useBookingPortal(clinicSlug)
  useClinicLook(clinicLook(query.data?.clinic.name, query.data?.specialties))
  useClinicBrand(query.data?.clinic)
  return (
    <BookingClinicTypeProvider value={query.data?.clinic.type ?? 'general'}>
      <BookingFlow clinicSlug={clinicSlug} query={query} />
    </BookingClinicTypeProvider>
  )
}

function BookingFlow({ clinicSlug, query }: { clinicSlug: string; query: ReturnType<typeof useBookingPortal> }) {
  const { t, bt, isMentalHealth } = useBookingCopy()
  const create = useSubmitBooking()
  const createTest = useSubmitTestBooking()
  const [step, setStep] = useState<BookingStep>('landing')
  const [department, setDepartment] = useState<Department | ''>('')
  const [specialtyId, setSpecialtyId] = useState('')
  const [doctorId, setDoctorId] = useState('')
  const [date, setDate] = useState('')
  const [pickedTime, setTime] = useState('')
  const [reference, setReference] = useState('')
  const [visitToken, setVisitToken] = useState<string | null>(null)
  const [patient, setPatient] = useState<BookingPatientValues | null>(null)
  // The patient's details, kept while the time is picked after them.
  const [draft, setDraft] = useState<BookingPatientValues | null>(null)
  // A test booked from the site's test button: no clinician picked.
  const [testId, setTestId] = useState('')
  // Back from a test's details reopens the test picker with what was chosen.
  const [reopenTest, setReopenTest] = useState(false)
  const testReturn = reopenTest && testId ? { testId, date, time: pickedTime } : null
  const data = query.data
  const isGoldClinic = Boolean(data && data.clinic.status !== 'suspended' && clinicBrand(data.clinic) === 'gold')
  // Dr Hamza's clinic asks who is booking first, then the time.
  const detailsFirst = isGoldClinic
  const stepNow = useRef(step)

  // Each booking step is its own history entry, so the phone's back button and
  // the back buttons go one step back instead of leaving the site.
  useEffect(() => {
    stepNow.current = step
    if (step === 'landing' || window.history.state?.bookingStep === step) return
    window.history.pushState({ ...window.history.state, bookingStep: step }, '')
  }, [step])
  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const previous = event.state?.bookingStep as BookingStep | undefined
      setReopenTest(stepNow.current === 'details' && !previous)
      // A sent booking is not reopened: going back from it returns to the clinic page.
      setStep(stepNow.current === 'done' || !previous ? 'landing' : previous)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // If the clinic site will not show (an error, a missing clinic), clear the logo loading screen now.
  useEffect(() => {
    if (query.isError || (query.isSuccess && !query.data)) window.dispatchEvent(new Event('hamza-ready'))
  }, [query.isError, query.isSuccess, query.data])

  // A clinician can be booked online for a specialty only when they offer an
  // active service in it; the service sets the visit length and price.
  const bookable = useMemo(() => {
    const services = (data?.services ?? []).filter((item) => item.active)
    return (doctorItem: { specialtyIds: string[]; serviceIds: string[] }, specialty: string) =>
      doctorItem.specialtyIds.includes(specialty)
      && services.some((item) => item.specialtyId === specialty && doctorItem.serviceIds.includes(item.id))
  }, [data?.services])
  const doctors = useMemo(
    () => (data?.doctors ?? []).filter((doctor) => bookable(doctor, specialtyId)),
    [bookable, data?.doctors, specialtyId],
  )
  const specialty = data?.specialties.find((item) => item.id === specialtyId)
  const doctor = data?.doctors.find((item) => item.id === doctorId)
  const test = testId ? data?.services.find((item) => item.id === testId) : undefined
  // The session types this clinician offers in the chosen specialty, e.g. an
  // in-clinic and an online session at different prices.
  const sessionOptions = useMemo(() => {
    if (!data || !doctor) {
      return []
    }
    const allServices = clinicBrand(data.clinic) === 'gold'
    // On the clinic's own site an Egyptian books the pound sessions, anyone else the dollar ones.
    const currency = allServices && draft?.nationality ? (draft.nationality === EGYPT ? 'EGP' : 'USD') : ''
    return data.services
      .filter((item) => item.active && doctor.serviceIds.includes(item.id) && (allServices || item.specialtyId === specialtyId))
      .filter((item) => !currency || item.currency === currency)
      .sort((a, b) => (a.mode === b.mode ? a.price - b.price : a.mode === 'in-person' ? -1 : 1))
  }, [data, doctor, specialtyId, draft])
  const [chosenServiceId, setChosenServiceId] = useState('')
  // A test from the clinic's site the visitor chose to send with this booking.
  const [screening, setScreening] = useState<SiteScreeningInput | null>(null)
  const service = sessionOptions.find((item) => item.id === chosenServiceId) ?? sessionOptions[0]
  const serviceId = service?.id

  // A gold clinic books any of the clinician's services, so the specialty follows the chosen one.
  // Adjusted while rendering, as React recommends, rather than in an effect.
  if (data && service && clinicBrand(data.clinic) === 'gold' && service.specialtyId !== specialtyId) {
    setSpecialtyId(service.specialtyId)
  }

  const days = useMemo(() => {
    if (!doctor) {
      return []
    }
    return Array.from({ length: 21 }, (_, index) => isoDate(addDays(new Date(), index + 1))).filter((value) => {
      const day = getDay(parseISO(value))
      return doctor.workingHours.find((item) => item.day === day)?.enabled
    })
  }, [doctor])

  const slotsQuery = useBookingSlots(clinicSlug, doctorId, date, serviceId)
  const slots = (slotsQuery.data ?? []).map((item) => ({
    time: item.time,
    available: item.available,
    byArrival: Boolean(item.byArrival),
  }))
  // A clinician seen in arrival order has one place a day: it is taken for the visitor, with no time to pick.
  const arrivalTime = !test && doctor?.byArrival ? slots.find((item) => item.byArrival && item.available)?.time ?? '' : ''
  const time = arrivalTime || pickedTime

  const specialtyGroups = useMemo(() => {
    const list = (data?.specialties ?? []).filter((item) => !department || item.department === department)
    const groups = new Map<Department, Specialty[]>()
    for (const item of list) {
      groups.set(item.department, [...(groups.get(item.department) ?? []), item])
    }
    return [...groups.entries()]
  }, [data?.specialties, department])

  function resetFlow() {
    setStep('landing')
    setTestId('')
    setDepartment('')
    setSpecialtyId('')
    setDoctorId('')
    setDate('')
    setTime('')
    setReference('')
    setPatient(null)
    setDraft(null)
  }

  function startSpecialty(id: string) {
    setTestId('')
    setSpecialtyId(id)
    setDoctorId('')
    setDate('')
    setTime('')
    setStep('doctor')
  }

  function startBooking() {
    setTestId('')
    setDepartment('')
    setStep('specialty')
  }

  function startDepartment(next: Department) {
    const options = (data?.specialties ?? []).filter((item) => item.department === next)
    setDepartment(next)
    if (options.length === 1) {
      startSpecialty(options[0].id)
      return
    }
    setStep('specialty')
  }

  function startDoctor(nextDoctorId: string, nextSpecialtyId: string) {
    const nextDoctor = data?.doctors.find((item) => item.id === nextDoctorId)
    setTestId('')
    setDepartment(nextDoctor?.department ?? '')
    setSpecialtyId(nextSpecialtyId)
    setDoctorId(nextDoctorId)
    setChosenServiceId('')
    setDate('')
    setTime('')
    setStep(detailsFirst ? 'details' : 'schedule')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function startTest(nextTestId: string, nextDate: string, nextTime: string) {
    setTestId(nextTestId)
    setDate(nextDate)
    setTime(nextTime)
    setScreening(null)
    setReopenTest(false)
    setStep('details')
    window.scrollTo({ top: 0 })
  }

  function submit(values: BookingPatientValues) {
    if (test) {
      createTest.mutate(
        { slug: clinicSlug, serviceId: test.id, date, time, ...values },
        {
          onSuccess: (result) => {
            setPatient(values)
            setReference(result.reference || result.appointment.id)
            setVisitToken(result.visitToken)
            setStep('done')
            toast.success(bt('saved'))
          },
          // Only a taken time says so; anything else is a plain error.
          onError: (error) => toast.error(isAxiosError(error) && error.response?.status === 409 ? t('booking.slotTaken') : t('common.errorMessage')),
        },
      )
      return
    }
    if (!data || !doctor) {
      return
    }
    create.mutate(
      {
        slug: clinicSlug,
        clinicId: data.clinic.id,
        specialtyId,
        doctorId: doctor.id,
        serviceId,
        date,
        time,
        ...values,
        phone: fullPhone(values.phone, values.phoneCountry),
        ...(values.nationality ? { nationality: nationalityText(values.nationality, 'ar'), nationalityCode: values.nationality } : {}),
        screening,
      },
      {
        onSuccess: (result) => {
          setScreening(null)
          setPatient(values)
          setReference(result.reference || result.appointment.id)
          setVisitToken(result.visitToken)
          setStep('done')
          toast.success(bt('saved'))
        },
        onError: (error) => toast.error(
          error instanceof Error && error.message === 'no-service' ? t('booking.noService') : t('booking.slotTaken'),
        ),
      },
    )
  }

  function goBack() {
    if (window.history.state?.bookingStep) window.history.back()
    else {
      setReopenTest(step === 'details')
      setStep('landing')
    }
  }


  if (isGoldClinic && data && step === 'landing') {
    return (
      <HamzaClinicSite
        clinic={data.clinic}
        specialties={data.specialties}
        doctors={data.doctors}
        services={data.services}
        onBook={startBooking}
        onBookWithResult={(result) => {
          setScreening(result)
          startBooking()
        }}
        onSpecialty={startSpecialty}
        onDoctor={startDoctor}
        onTest={startTest}
        testReturn={testReturn}
        onTestClose={() => setReopenTest(false)}
      />
    )
  }

  return (
    <div className={isGoldClinic ? 'hamza-site min-h-screen text-[#1c1608]' : 'app-canvas min-h-screen text-slate-900 dark:text-slate-100'} style={isGoldClinic ? { colorScheme: 'light' } : undefined}>
      {isGoldClinic && data ? (
        <HamzaFlowHeader clinicName={data.clinic.name} onHome={() => setStep('landing')} onBack={goBack} />
      ) : (
        <ClinicHeader clinicName={data?.clinic.name} logo={data?.clinic.logo} />
      )}
      <main className={isGoldClinic ? 'hamza-flow mx-auto max-w-5xl px-4 py-8 sm:px-6' : 'mx-auto max-w-5xl px-4 py-8 sm:px-6'}>
        <QueryState isLoading={query.isLoading} isError={query.isError} onRetry={() => void query.refetch()}>
          {!data ? (
            <EmptyState title={t('booking.clinicNotFound')} description={t('booking.clinicNotFoundDescription')} />
          ) : data.clinic.status === 'suspended' ? (
            <EmptyState title={t('booking.suspended')} description={t('booking.suspendedDescription')} />
          ) : (
            <div key={step} className="page-enter space-y-6">
              <BookingProgress step={step} detailsFirst={detailsFirst} />
              {step === 'landing' && isMentalHealth ? (
                <MentalHealthLanding
                  clinic={data.clinic}
                  specialties={data.specialties}
                  doctors={data.doctors}
                  services={data.services}
                  onBook={startBooking}
                  onDepartment={startDepartment}
                  onDoctor={startDoctor}
                />
              ) : null}
              {step === 'landing' && !isMentalHealth ? (
                <ClinicHero
                  clinic={data.clinic}
                  specialties={data.specialties}
                  doctors={data.doctors}
                  services={data.services}
                  onBook={startBooking}
                  onSpecialty={startSpecialty}
                  onDoctor={startDoctor}
                />
              ) : null}

              {step === 'specialty' ? (
                <section className="space-y-4">
                  <div>
                    <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">{bt('selectSpecialty')}</h1>
                    <p className="mt-1 text-sm text-slate-500">
                      {department ? `${data.clinic.name} · ${t(`departments.${department}`)}` : data.clinic.name}
                    </p>
                  </div>
                  {specialtyGroups.length === 0 ? (
                    <EmptyState title={bt('noSpecialties')} description={t('booking.suspendedDescription')} />
                  ) : (
                    specialtyGroups.map(([groupDepartment, items]) => (
                      <div key={groupDepartment} className="space-y-3">
                        {specialtyGroups.length > 1 ? (
                          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                            <DepartmentIcon department={groupDepartment} className="h-4 w-4 text-teal-700" />
                            {t(`departments.${groupDepartment}`)}
                          </h2>
                        ) : null}
                        <div className="stagger grid gap-3 sm:grid-cols-2">
                          {items.map((item) => (
                            <SpecialtyCard
                              key={item.id}
                              specialty={item}
                              doctorCount={data.doctors.filter((doctorItem) => bookable(doctorItem, item.id)).length}
                              selected={specialtyId === item.id}
                              onSelect={() => startSpecialty(item.id)}
                            />
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                  <Button variant="secondary" onClick={goBack}>{t('common.back')}</Button>
                </section>
              ) : null}

              {step === 'doctor' ? (
                <section className="space-y-4">
                  <div>
                    <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">{bt('selectDoctor')}</h1>
                    <p className="mt-1 text-sm text-slate-500">
                      {specialty ? contentText(t, specialty.nameKey, specialty.name) : ''}
                    </p>
                  </div>
                  {doctors.length === 0 ? (
                    <EmptyState title={bt('noDoctors')} description={bt('description')} />
                  ) : (
                    <div className="grid gap-3">
                      {doctors.map((item) => (
                        <DoctorCard
                          key={item.id}
                          doctor={item}
                          specialty={specialty}
                          fee={data.services.find((service) => item.serviceIds.includes(service.id) && service.specialtyId === specialtyId)
                            ?? data.services.find((service) => item.serviceIds.includes(service.id))}
                          selected={doctorId === item.id}
                          onSelect={() => startDoctor(item.id, specialtyId)}
                        />
                      ))}
                    </div>
                  )}
                  <Button
                    variant="secondary"
                    onClick={goBack}
                  >
                    {t('common.back')}
                  </Button>
                </section>
              ) : null}

              {step === 'schedule' && doctor ? (
                <section className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
                  <div className={cn(cardClass, 'depth-panel min-w-0 space-y-6 p-5')}>
                    <div>
                      <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">{t('booking.stepSchedule')}</h1>
                      <p className="mt-1 text-sm text-slate-500">{fullName(doctor)}</p>
                    </div>
                    {sessionOptions.length > 1 ? (
                      <SessionTypeSelector
                        services={sessionOptions}
                        hideDuration={isGoldClinic}
                        value={serviceId ?? ''}
                        onChange={(next) => {
                          setChosenServiceId(next)
                          setTime('')
                        }}
                      />
                    ) : null}
                    {!sessionOptions.length && draft?.nationality ? (
                      <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-100 dark:ring-amber-900">{t('booking.noSessionForNationality')}</p>
                    ) : <>
                    <DateSelector
                      dates={days}
                      value={date}
                      onChange={(next) => {
                        setDate(next)
                        setTime('')
                      }}
                    />
                    {date && !arrivalTime ? (
                      slotsQuery.isLoading ? (
                        <p className="text-sm text-slate-500">{t('common.loading')}</p>
                      ) : (
                        <TimeSlotSelector slots={slots} value={time} onChange={setTime} />
                      )
                    ) : null}
                    </>}
                    <div className="flex justify-between gap-2">
                      <Button variant="secondary" onClick={goBack}>{t('common.back')}</Button>
                      {detailsFirst && draft ? (
                        <Button disabled={!date || !time || create.isPending} onClick={() => submit(draft)}>
                          {create.isPending ? t('common.saving') : t('booking.confirm')}
                        </Button>
                      ) : (
                        <Button disabled={!date || !time} onClick={() => setStep('details')}>{t('booking.continue')}</Button>
                      )}
                    </div>
                  </div>
                  <div className="space-y-4">
                    {/* A clinician seen by arrival order has no set times to show. */}
                    {doctor.byArrival ? null : (
                      <div className={cn(cardClass, 'depth-panel p-5')}>
                        <h2 className="text-base font-semibold">{bt('doctorHours')}</h2>
                        <div className="mt-4">
                          <WorkingHoursList hours={doctor.workingHours} />
                        </div>
                      </div>
                    )}
                    {specialty && date && time ? (
                      <BookingSummary
                        clinicName={data.clinic.name}
                        specialtyName={contentText(t, specialty.nameKey, specialty.name)}
                        doctorName={fullName(doctor)}
                        date={date}
                        time={time}
                        byArrival={doctor?.byArrival}
                        service={service}
                      />
                    ) : null}
                  </div>
                </section>
              ) : null}

              {step === 'details' && test ? (
                <section className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
                  <div className={cn(cardClass, 'depth-panel p-5')}>
                    <h1 className="mb-4 text-2xl font-semibold text-slate-900 dark:text-slate-50">
                      {bt('patientDetails')}
                    </h1>
                    <PatientInformationForm
                      pending={createTest.isPending}
                      onBack={goBack}
                      onSubmit={submit}
                    />
                  </div>
                  <BookingSummary
                    clinicName={data.clinic.name}
                    specialtyName=""
                    doctorName=""
                    testName={test.name}
                    date={date}
                    time={time}
                    service={test}
                  />
                </section>
              ) : null}

              {step === 'details' && !test && doctor && specialty ? (
                <section className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
                  <div className={cn(cardClass, 'depth-panel p-5')}>
                    <h1 className="mb-4 text-2xl font-semibold text-slate-900 dark:text-slate-50">
                      {bt('patientDetails')}
                    </h1>
                    {screening ? (
                      <div className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-100 dark:ring-amber-900">
                        <span>{t('booking.screeningAttached', { title: screening.title })}</span>
                        <button type="button" className="shrink-0 font-semibold underline-offset-2 hover:underline" onClick={() => setScreening(null)}>
                          {t('booking.screeningRemove')}
                        </button>
                      </div>
                    ) : null}
                    <PatientInformationForm
                      pending={create.isPending}
                      onBack={goBack}
                      initialValues={draft}
                      withCountry={isGoldClinic}
                      submitLabel={detailsFirst ? t('booking.continue') : undefined}
                      onSubmit={detailsFirst ? (values) => {
                        setDraft(values)
                        setStep('schedule')
                        window.scrollTo({ top: 0 })
                      } : submit}
                    />
                  </div>
                  {date && time ? (
                    <BookingSummary
                      clinicName={data.clinic.name}
                      specialtyName={contentText(t, specialty.nameKey, specialty.name)}
                      doctorName={fullName(doctor)}
                      date={date}
                      time={time}
                      byArrival={doctor?.byArrival}
                      service={service}
                    />
                  ) : null}
                </section>
              ) : null}

              {step === 'done' && test && patient ? (
                <BookingConfirmation
                  clinicName={data.clinic.name}
                  specialtyName=""
                  doctorName=""
                  testName={test.name}
                  date={date}
                  time={time}
                  patientName={`${patient.firstName} ${patient.lastName}`.trim()}
                  phone={patient.phone}
                  reference={reference}
                  visitToken={visitToken}
                  onRestart={resetFlow}
                  onBackToClinic={resetFlow}
                />
              ) : null}

              {step === 'done' && !test && doctor && specialty && patient ? (
                <BookingConfirmation
                  clinicName={data.clinic.name}
                  specialtyName={contentText(t, specialty.nameKey, specialty.name)}
                  doctorName={fullName(doctor)}
                  date={date}
                  time={time}
                  byArrival={doctor?.byArrival}
                  patientName={`${patient.firstName} ${patient.lastName}`.trim()}
                  phone={patient.phone}
                  reference={reference}
                  visitToken={visitToken}
                  onRestart={resetFlow}
                  onBackToClinic={resetFlow}
                />
              ) : null}
            </div>
          )}
        </QueryState>
      </main>
      <LegalLinks className={isGoldClinic ? 'pb-8 text-center text-xs text-[#8a7350]' : 'pb-8 text-center text-xs text-slate-500'} />
    </div>
  )
}
