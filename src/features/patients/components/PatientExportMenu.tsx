import { Download } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { Menu, MenuItem } from '../../../components/ui/Menu.tsx'
import { useCanImportPatients, useDoctors, useIsClinicalRole } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { clinicApi } from '../../../services/clinic-api.ts'
import type { Patient } from '../../../types/patient.types.ts'
import { downloadCsv, exportName, patientsCsv, recordsCsv } from '../utils/export.ts'

/**
 * Downloads patients' details, or their clinical notes, as a spreadsheet in
 * the same layout the import reads. `patients` is who is exported: one patient,
 * the ones ticked, or the whole list.
 */
export function PatientExportMenu({ patients, label }: { patients: Patient[]; label?: string }) {
  const { t } = useTranslation()
  const allowed = useCanImportPatients()
  const clinical = useIsClinicalRole()
  const doctors = useDoctors()
  const [busy, setBusy] = useState(false)

  if (!allowed || patients.length === 0) return null

  async function exportPatients() {
    downloadCsv(exportName('patients'), patientsCsv(patients, doctors.data ?? []))
    void clinicApi.logExport(patients.length, 0).catch(() => undefined)
    toast.success(t('patients.export.done', { count: patients.length }))
  }

  async function exportRecords() {
    setBusy(true)
    try {
      const ids = new Set(patients.map((patient) => patient.id))
      // Only notes the member may read come back from the server.
      const records = (await clinicApi.records({})).filter((record) => ids.has(record.patientId))
      if (records.length === 0) {
        toast.info(t('patients.export.noRecords'))
        return
      }
      downloadCsv(exportName('medical-records'), recordsCsv(records, patients, doctors.data ?? [], t))
      void clinicApi.logExport(patients.length, records.length).catch(() => undefined)
      toast.success(t('patients.export.recordsDone', { count: records.length }))
    } catch (error) {
      toast.error(getApiErrorMessage(error, t('common.errorMessage')))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Menu
      label={t('patients.export.title')}
      trigger={
        <Button variant="secondary" disabled={busy}>
          <Download className="h-4 w-4" />
          {label ?? t('patients.export.title')}
        </Button>
      }
    >
      <p className="px-3 py-1 text-xs text-slate-500">{t('patients.export.scope', { count: patients.length })}</p>
      <MenuItem onSelect={() => void exportPatients()}>{t('patients.export.patients')}</MenuItem>
      {clinical ? <MenuItem onSelect={() => void exportRecords()}>{t('patients.export.records')}</MenuItem> : null}
    </Menu>
  )
}
