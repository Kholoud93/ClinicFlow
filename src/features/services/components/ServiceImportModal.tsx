import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { useDoctors, useSpecialties } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { refreshClinicData } from '../../../lib/query-client.ts'
import { clinicApi, type ServiceImportItem } from '../../../services/clinic-api.ts'
import type { Doctor } from '../../../types/doctor.types.ts'
import { contentText } from '../../../utils/content.ts'
import { fullName } from '../../../utils/people.ts'
import { readSpreadsheet, SpreadsheetError } from '../../patients/utils/spreadsheet.ts'

type Table = string[][]
type OldService = { key: string; name: string; group: string; price: number; online: boolean }
type Group = { name: string; specialtyId: string; minutes: number }

const has = (table: Table, ...names: string[]) => names.every((name) => (table[0] ?? []).some((cell) => cell.trim() === name))

function records(table: Table) {
  const [header = [], ...rows] = table
  return rows.filter((cells) => cells.some(Boolean)).map((cells) => Object.fromEntries(header.map((name, index) => [name.trim(), (cells[index] ?? '').trim()])))
}

/** Services from a Dentolize backup: procedures.csv, with procedureGroups.csv naming their groups. */
function oldServices(tables: Table[]): OldService[] | null {
  const procedures = tables.find((table) => has(table, 'id', 'name', 'groupId', 'defaultPrice'))
  if (!procedures) return null
  const rows = records(procedures).filter((item) => item.active !== 'false')
  const groupIds = new Set(rows.map((item) => item.groupId))
  const groups = new Map(
    tables
      .filter((table) => table !== procedures && has(table, 'id', 'name'))
      .map((table) => records(table))
      .find((list) => list.some((item) => groupIds.has(item.id)))
      ?.map((item) => [item.id, item.name.trim()]) ?? [],
  )
  return rows.map((item) => ({
    key: item.id,
    name: item.name.replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim().slice(0, 120),
    group: groups.get(item.groupId) || '—',
    price: Math.max(0, Number(item.defaultPrice) || 0),
    online: /online/i.test(item.name),
  })).filter((item) => item.name.length >= 2)
}

const words = (value: string) => value.toLowerCase().split(/[^\p{L}]+/u).filter((word) => word.length > 2)

/** The clinicians a service's name points to ("CBT (Mrs-Aya )"), else all of the specialty's. */
function defaultDoctors(name: string, doctors: Doctor[]) {
  const inName = new Set(words(name))
  const named = doctors.filter((doctor) => words(fullName(doctor)).some((word) => inName.has(word)))
  return (named.length ? named : doctors).map((doctor) => doctor.id)
}

/** Adds a clinic's services from its Dentolize backup in one go. */
export function ServiceImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const specialties = useSpecialties()
  const doctors = useDoctors()
  const input = useRef<HTMLInputElement>(null)
  const [services, setServices] = useState<OldService[]>([])
  const [groups, setGroups] = useState<Group[]>([])
  const [skipped, setSkipped] = useState<string[]>([])
  const [offeredBy, setOfferedBy] = useState<Record<string, string[]>>({})
  const [fileError, setFileError] = useState('')
  const [busy, setBusy] = useState(false)

  const groupOf = (service: OldService) => groups.find((group) => group.name === service.group)
  const doctorsOf = (specialtyId: string) => (doctors.data ?? []).filter((doctor) => doctor.specialtyIds.includes(specialtyId) || doctor.specialtyId === specialtyId)

  function reset() {
    setServices([])
    setGroups([])
    setSkipped([])
    setOfferedBy({})
    setFileError('')
  }

  async function onFiles(files: File[]) {
    if (files.length === 0) return
    reset()
    try {
      const list = oldServices(await Promise.all(files.map((file) => readSpreadsheet(file))))
      if (!list) return setFileError(t('serviceImport.notProcedures'))
      if (list.length === 0) return setFileError(t('patients.import.fileErrors.empty'))
      const first = specialties.data?.find((item) => !item.deleted)?.id ?? ''
      const nextGroups = [...new Set(list.map((item) => item.group))].map((name) => ({ name, specialtyId: first, minutes: 60 }))
      setServices(list)
      setGroups(nextGroups)
      setOfferedBy(Object.fromEntries(list.map((item) => [item.key, defaultDoctors(item.name, doctorsOf(first))])))
    } catch (error) {
      setFileError(t(`patients.import.fileErrors.${error instanceof SpreadsheetError ? error.code : 'read'}`))
    } finally {
      if (input.current) input.current.value = ''
    }
  }

  function changeGroup(name: string, change: Partial<Group>) {
    setGroups((current) => current.map((group) => (group.name === name ? { ...group, ...change } : group)))
    // A new specialty brings its own clinicians.
    if (change.specialtyId !== undefined) {
      const specialtyId = change.specialtyId
      setOfferedBy((current) => ({
        ...current,
        ...Object.fromEntries(services.filter((item) => item.group === name).map((item) => [item.key, defaultDoctors(item.name, doctorsOf(specialtyId))])),
      }))
    }
  }

  const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value])
  const chosen = services.filter((item) => !skipped.includes(item.key))

  async function confirm() {
    const payload: ServiceImportItem[] = chosen.map((item) => {
      const group = groupOf(item)!
      return {
        name: item.name,
        specialtyId: group.specialtyId,
        durationMinutes: group.minutes,
        price: item.price,
        mode: item.online ? 'online' : 'in-person',
        doctorIds: offeredBy[item.key] ?? [],
      }
    })
    setBusy(true)
    try {
      const result = await clinicApi.importServices(payload, false)
      await refreshClinicData()
      toast.success(t('serviceImport.done', { count: result.created }))
      if (result.duplicates) toast.info(t('serviceImport.duplicates', { count: result.duplicates }))
      reset()
      onClose()
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('common.errorMessage')))
    } finally {
      setBusy(false)
    }
  }

  const specialtyOptions = (specialties.data ?? []).filter((item) => !item.deleted).map((item) => ({ value: item.id, label: `${contentText(t, item.nameKey, item.name)} · ${t(`departments.${item.department}`)}` }))
  const ready = chosen.length > 0 && groups.every((group) => group.specialtyId && group.minutes >= 5)

  return (
    <Modal open={open} wide title={t('serviceImport.title')} onClose={() => { reset(); onClose() }}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant={services.length ? 'secondary' : 'primary'} onClick={() => input.current?.click()} disabled={busy}>
            {services.length ? t('patients.import.chooseAnother') : t('patients.import.choose')}
          </Button>
          <input
            ref={input}
            type="file"
            accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            multiple
            className="sr-only"
            aria-label={t('patients.import.choose')}
            onChange={(event) => void onFiles([...(event.target.files ?? [])])}
          />
          {services.length ? <span className="text-sm text-slate-500">{t('serviceImport.count', { count: services.length })}</span> : null}
        </div>
        {fileError ? <p role="alert" className="text-sm text-rose-600">{fileError}</p> : null}

        {groups.map((group) => (
          <section key={group.name} className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <h3 className="font-semibold"><bdi>{group.name}</bdi></h3>
            <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
              <Select label={t('common.specialty')} value={group.specialtyId} disabled={busy} onChange={(event) => changeGroup(group.name, { specialtyId: event.target.value })} options={specialtyOptions} />
              <Input label={t('common.duration')} type="number" min={5} max={480} value={group.minutes} disabled={busy} onChange={(event) => changeGroup(group.name, { minutes: Number(event.target.value) })} />
            </div>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {services.filter((item) => item.group === group.name).map((item) => {
                const off = skipped.includes(item.key)
                return (
                  <li key={item.key} className="space-y-2 py-3">
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={!off} disabled={busy} onChange={() => setSkipped((current) => toggle(current, item.key))} />
                      <bdi dir="ltr" className="font-medium">{item.name}</bdi>
                      <span className="ms-auto shrink-0 text-slate-500 tabular-nums">{item.price}</span>
                    </label>
                    {!off ? (
                      <div className="flex flex-wrap gap-x-4 gap-y-1 ps-6">
                        {doctorsOf(group.specialtyId).map((doctor) => (
                          <label key={doctor.id} className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                            <input type="checkbox" checked={(offeredBy[item.key] ?? []).includes(doctor.id)} disabled={busy} onChange={() => setOfferedBy((current) => ({ ...current, [item.key]: toggle(current[item.key] ?? [], doctor.id) }))} />
                            {fullName(doctor)}
                          </label>
                        ))}
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}

        {services.length ? (
          <div className="sticky -bottom-5 -mx-5 -mb-5 flex justify-end border-t border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
            <Button onClick={() => void confirm()} disabled={busy || !ready}>{t('serviceImport.confirm', { count: chosen.length })}</Button>
          </div>
        ) : null}
      </div>
    </Modal>
  )
}
