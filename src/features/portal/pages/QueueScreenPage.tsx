import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { useClinicBrand } from '../../../hooks/use-clinic-brand.ts'
import { useQueueScreen } from '../../../hooks/use-clinic.ts'
import type { QueueScreenPatient } from '../../../types/front-desk.types.ts'

function label(patient: QueueScreenPatient, numberWord: string) {
  const name = patient.fileNumber ? `#${patient.fileNumber} · ${patient.name}` : patient.name
  // Seen in arrival order: the number the patient was given at the desk comes first.
  return patient.turnNumber ? `${numberWord} ${patient.turnNumber} · ${name}` : name
}

/**
 * The waiting-room screen for a TV at reception: for each clinician, who is
 * in now and who is next. It refreshes on its own and shows first names only.
 */
export function QueueScreenPage() {
  const { t, i18n } = useTranslation()
  const { token = '' } = useParams()
  const query = useQueueScreen(token)
  useClinicBrand(query.data?.clinic)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  const data = query.data
  const clock = new Intl.DateTimeFormat(i18n.language.startsWith('ar') ? 'ar-EG' : 'en-GB', { hour: 'numeric', minute: '2-digit' }).format(now)

  if (query.isError) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 p-8 text-center text-white">
        <p className="text-2xl">{t('queue.screen.invalid')}</p>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-teal-900 via-slate-900 to-slate-950 p-6 text-white sm:p-10">
      <header className="mb-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {data?.clinic.logo ? <img src={data.clinic.logo} alt="" className="h-14 w-14 rounded-2xl bg-white object-contain p-1" /> : null}
          <h1 className="text-3xl font-bold sm:text-4xl">{data?.clinic.name ?? ''}</h1>
        </div>
        <p className="text-3xl font-semibold tabular-nums sm:text-4xl">{clock}</p>
      </header>

      {!data ? (
        <p className="text-xl opacity-70">{t('common.loading')}</p>
      ) : data.doctors.length === 0 ? (
        <p className="mt-24 text-center text-3xl opacity-80">{t('queue.screen.empty')}</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {data.doctors.map((doctor) => (
            <section key={doctor.doctorId} className="rounded-3xl bg-white/10 p-6 shadow-xl ring-1 ring-white/10 backdrop-blur">
              <h2 className="text-2xl font-bold">{doctor.name}</h2>
              <div className="mt-4 rounded-2xl bg-emerald-500/90 p-4">
                <p className="text-sm font-medium opacity-90">{t('queue.screen.inNow')}</p>
                <p className="mt-1 text-3xl font-bold">{doctor.inSession.length ? doctor.inSession.map((patient) => label(patient, t('queue.screen.number'))).join('، ') : '—'}</p>
              </div>
              <p className="mt-5 text-sm font-medium opacity-80">{t('queue.screen.next')}</p>
              {doctor.waiting.length === 0 ? (
                <p className="mt-2 text-lg opacity-60">{t('queue.screen.nobodyWaiting')}</p>
              ) : (
                <ol className="mt-2 space-y-2">
                  {doctor.waiting.slice(0, 6).map((patient, index) => (
                    <li key={`${patient.name}-${index}`} className="flex items-center justify-between gap-3 rounded-xl bg-white/5 px-4 py-3">
                      <span className="flex items-center gap-3 text-xl font-semibold">
                        {/* By arrival order the circle holds the patient's own number, the one they were told. */}
                        <span className="flex h-8 min-w-8 items-center justify-center rounded-full bg-white/15 px-1.5 text-base">{patient.turnNumber ?? index + 1}</span>
                        {label({ ...patient, turnNumber: null }, t('queue.screen.number'))}
                      </span>
                      {patient.waitMinutes > 0 ? <span className="text-sm opacity-75">{t('queue.screen.about', { count: patient.waitMinutes })}</span> : null}
                    </li>
                  ))}
                </ol>
              )}
            </section>
          ))}
        </div>
      )}
    </main>
  )
}
