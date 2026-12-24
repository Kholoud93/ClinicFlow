import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { Pagination } from '../../../components/shared/Pagination.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { TabPanel, Tabs } from '../../../components/ui/Tabs.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useAppointments, useCan, useCurrentClinic, useCanBook, useCanDelete, useDoctors, usePatients, useServices } from '../../../hooks/use-clinic.ts'
import { usePagedItems } from '../../../hooks/use-paged-items.ts'
import type { Appointment } from '../../../types/appointment.types.ts'
import { cn } from '../../../utils/cn.ts'
import { clinicTodayIso } from '../../../utils/formatDate.ts'
import { AppointmentCalendar } from '../components/AppointmentCalendar.tsx'
import { AppointmentFilters } from '../components/AppointmentFilters.tsx'
import { AppointmentForm } from '../components/AppointmentForm.tsx'
import { AppointmentsTable } from '../components/AppointmentsTable.tsx'
import { DayOffDialog, DayOffPatients } from '../components/DayOff.tsx'

export function AppointmentsPage() {
  const { t } = useTranslation()
  const appointments = useAppointments()
  const clinic = useCurrentClinic()
  const patients = usePatients()
  const doctors = useDoctors()
  const services = useServices()
  const [tab, setTab] = useState('list')
  const [status, setStatus] = useState('all')
  const [doctorId, setDoctorId] = useState('all')
  const [date, setDate] = useState('')
  const [editing, setEditing] = useState<Appointment | null>(null)
  // ?patient=…&doctor=… opens a new booking for them, e.g. from a follow-up that is due.
  const [params, setParams] = useSearchParams()
  const bookFor = params.get('patient') ?? undefined
  const bookWith = params.get('doctor') ?? undefined
  const [creating, setCreating] = useState(Boolean(bookFor))
  const [bookOn, setBookOn] = useState<string | undefined>(undefined)
  const [dayOff, setDayOff] = useState(false)
  // ?absent=1: opened from a clinician's day-off notice.
  const fromDayOffNotice = params.get('absent') === '1'
  const remove = useRecordDelete()
  const canDelete = useCanDelete('appointments')
  const canEdit = useCan('appointments.edit')
  const canBook = useCanBook()
  const isLoading = appointments.isLoading || patients.isLoading || doctors.isLoading || services.isLoading
  const isError = appointments.isError || patients.isError || doctors.isError || services.isError
  const filtered = (appointments.data ?? []).filter((item) => {
    const matchesStatus = status === 'all' || item.status === status
    const matchesDoctor = doctorId === 'all' || item.doctorId === doctorId
    const matchesDate = !date || item.date === date
    return matchesStatus && matchesDoctor && matchesDate
  })
  // Today and what's coming first (soonest on top), then past visits, latest first.
  const today = clinicTodayIso(clinic.data?.timezone)
  filtered.sort((a, b) => {
    const aKey = `${a.date} ${a.time}`
    const bKey = `${b.date} ${b.time}`
    const aPast = a.date < today
    const bPast = b.date < today
    if (aPast !== bPast) return aPast ? 1 : -1
    return aPast ? bKey.localeCompare(aKey) : aKey.localeCompare(bKey)
  })
  const page = usePagedItems(filtered, `${status}:${doctorId}:${date}`)

  return (
    <QueryState
      isLoading={isLoading}
      isError={isError}
      onRetry={() => {
        void appointments.refetch()
        void patients.refetch()
        void doctors.refetch()
        void services.refetch()
      }}
    >
      <PageHeader
        title={t('appointments.title')}
        description={t('appointments.description')}
        actions={canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setDayOff(true)}>{t('appointments.dayOff.button')}</Button>
            {canBook ? <Button onClick={() => { setBookOn(undefined); setParams({}); setCreating(true) }}>{t('appointments.add')}</Button> : null}
          </div>
        ) : undefined}
      />
      <DayOffPatients highlight={fromDayOffNotice} />
      <DayOffDialog open={dayOff} onClose={() => setDayOff(false)} doctors={doctors.data ?? []} />
      <Tabs
        label={t('appointments.title')}
        value={tab}
        onValueChange={setTab}
        tabs={[
          { id: 'list', label: t('appointments.list') },
          { id: 'calendar', label: t('appointments.calendar') },
        ]}
      >
        <TabPanel value="list">
          <AppointmentFilters
            status={status}
            doctorId={doctorId}
            date={date}
            doctors={doctors.data ?? []}
            onStatus={setStatus}
            onDoctor={setDoctorId}
            onDate={setDate}
          />
          {filtered.length === 0 ? (
            <EmptyState title={t('common.emptyTitle')} description={t('appointments.empty')} />
          ) : (
            <>
              <AppointmentsTable
                appointments={page.items}
                patients={patients.data ?? []}
                doctors={doctors.data ?? []}
                services={services.data ?? []}
                onEdit={canEdit ? setEditing : undefined}
                onDelete={canDelete ? (appointment) => remove(`/appointments/${appointment.id}`) : undefined}
              />
              <Pagination page={page.page} pages={page.pages} onPage={page.setPage} />
            </>
          )}
        </TabPanel>
        <TabPanel value="calendar">
          <section className={cn(cardClass, 'p-4')}>
            <AppointmentCalendar
              appointments={appointments.data ?? []}
              patients={patients.data ?? []}
              selected={date}
              onSelect={(value) => {
                setDate(value)
                setTab('list')
              }}
              onBook={canBook ? (value) => { setBookOn(value); setCreating(true) } : undefined}
            />
          </section>
        </TabPanel>
      </Tabs>
      <Modal wide open={creating || Boolean(editing)} title={editing ? t('appointments.edit') : t('appointments.add')} onClose={() => { setCreating(false); setEditing(null); setParams({}) }}>
        {creating || editing ? (
          <AppointmentForm
            key={editing?.id ?? `new-${bookOn ?? ''}`}
            appointment={editing ?? undefined}
            initialDate={editing ? undefined : bookOn}
            initialPatientId={editing ? undefined : bookFor}
            initialDoctorId={editing ? undefined : bookWith}
            patients={patients.data ?? []}
            doctors={doctors.data ?? []}
            services={services.data ?? []}
            appointments={appointments.data ?? []}
            onCancel={() => { setCreating(false); setEditing(null); setParams({}) }}
            onSaved={() => { setCreating(false); setEditing(null); setParams({}) }}
          />
        ) : null}
      </Modal>
    </QueryState>
  )
}
