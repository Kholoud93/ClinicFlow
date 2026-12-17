import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { usePadImage, usePatients, usePrescriptionPad } from '../../../hooks/use-clinic.ts'
import type { Prescription } from '../../../types/prescription.types.ts'
import { formatDate } from '../../../utils/formatDate.ts'
import { findName } from '../../../utils/people.ts'
import { PadSheet } from '../../prescriptions/components/PadSheet.tsx'

/** One prescription as a small copy of the saved sheet; opens it in full. */
function PrescriptionThumb({ prescription }: { prescription: Prescription }) {
  const { t, i18n } = useTranslation()
  const patients = usePatients()
  const pad = usePrescriptionPad()
  const background = usePadImage('background', pad.data?.background)
  const signature = usePadImage(`signatures/${prescription.doctorId}`, pad.data?.signatures?.[prescription.doctorId])
  const cancelled = prescription.status === 'cancelled'

  return (
    <Link
      to={`/app/prescriptions/${prescription.id}`}
      aria-label={`${t('prescriptions.title')} ${prescription.reference}`}
      className={`block w-36 shrink-0 overflow-hidden rounded-lg ring-1 ring-slate-200 transition hover:ring-2 hover:ring-amber-400 dark:ring-slate-700 ${cancelled ? 'opacity-50' : ''}`}
    >
      {background && pad.data ? (
        <PadSheet
          background={background}
          layout={pad.data.layout}
          signature={signature || undefined}
          values={{
            name: findName(patients.data, prescription.patientId),
            date: formatDate(prescription.date, 'en'),
            diagnosis: prescription.diagnosis,
            notes: prescription.notes,
            items: prescription.items,
          }}
        />
      ) : (
        <div className="aspect-[1/1.41] space-y-1 bg-white p-2 text-[9px] leading-tight text-slate-800">
          <p className="font-mono text-[8px] text-slate-500">{prescription.reference} · {formatDate(prescription.date, i18n.language)}</p>
          <p className="font-serif text-sm font-bold">℞</p>
          {prescription.items.slice(0, 6).map((item, index) => (
            <p key={index} dir="auto" className="truncate">
              <span className="font-semibold">{item.drugName}</span> {item.dose}
            </p>
          ))}
        </div>
      )}
    </Link>
  )
}

export function SessionPrescriptions({ prescriptions }: { prescriptions: Prescription[] }) {
  if (prescriptions.length === 0) return null
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {prescriptions.map((item) => <PrescriptionThumb key={item.id} prescription={item} />)}
    </div>
  )
}
