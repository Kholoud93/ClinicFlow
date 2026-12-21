import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { SearchInput } from '../../../components/common/SearchInput.tsx'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Badge } from '../../../components/ui/Badge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { EmptyState } from '../../../components/ui/EmptyState.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { TabPanel, Tabs } from '../../../components/ui/Tabs.tsx'
import { RecordActions } from '../../../components/ui/RecordActions.tsx'
import { useRecordDelete } from '../../../hooks/use-record-delete.ts'
import { DataTable, MobileCards, RecordCard, THead, Td, Th } from '../../../components/ui/Table.tsx'
import { useDoctors, useCanPrescribe, useMyClinicianProfile, useMyClinicRole, usePatients, usePrescriptions } from '../../../hooks/use-clinic.ts'
import type { Prescription } from '../../../types/prescription.types.ts'
import { formatDate } from '../../../utils/formatDate.ts'
import { findName } from '../../../utils/people.ts'
import { DrugList } from '../components/DrugList.tsx'
import { PadSettings } from '../components/PadSettings.tsx'
import { PrescriptionForm } from '../components/PrescriptionForm.tsx'
import { foldText } from '../../../utils/search-text.ts'

function StatusTag({ prescription }: { prescription: Prescription }) {
  const { t } = useTranslation()
  return prescription.status === 'cancelled'
    ? <Badge tone="danger">{t('prescriptions.cancelled')}</Badge>
    : <Badge tone="success">{t('prescriptions.active')}</Badge>
}

export function PrescriptionsPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const prescriptions = usePrescriptions()
  const patients = usePatients()
  const doctors = useDoctors()
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const [tab, setTab] = useState('list')
  const canPrescribe = useCanPrescribe()
  const managesPad = ['owner', 'admin'].includes(useMyClinicRole() ?? '')
  const me = useMyClinicianProfile()
  // As the server allows: the prescribing doctor while it's active, or the owner or an admin.
  const canDelete = (item: { doctorId: string; status: string }) => managesPad || (item.status === 'active' && me.data?.id === item.doctorId)
  const remove = useRecordDelete()
  const term = foldText(search)
  const filtered = (prescriptions.data ?? []).filter((item) =>
    foldText(`${findName(patients.data, item.patientId)} ${item.reference} ${item.items.map((entry) => entry.drugName).join(' ')}`)
      .includes(term))

  return (
    <QueryState isLoading={prescriptions.isLoading || patients.isLoading || doctors.isLoading} isError={prescriptions.isError} onRetry={() => void prescriptions.refetch()}>
      <PageHeader
        title={t('prescriptions.title')}
        description={t('prescriptions.description')}
        actions={canPrescribe ? <Button onClick={() => setCreating(true)}>{t('prescriptions.add')}</Button> : undefined}
      />
      <Tabs
        label={t('prescriptions.title')}
        value={tab}
        onValueChange={setTab}
        tabs={[
          { id: 'list', label: t('drugs.listTab') },
          { id: 'drugs', label: t('drugs.tab') },
          ...(canPrescribe || managesPad ? [{ id: 'pad', label: t('pad.tab') }] : []),
        ]}
      >
        <TabPanel value="list">
          <div className="mb-4 max-w-md"><SearchInput label={t('prescriptions.search')} value={search} onChange={setSearch} /></div>
          {filtered.length === 0 ? <EmptyState title={t('common.emptyTitle')} description={t('prescriptions.empty')} /> : (
            <>
              <DataTable>
                <THead>
                  <tr>
                    <Th>{t('prescriptions.reference')}</Th>
                    <Th>{t('common.patient')}</Th>
                    <Th>{t('common.date')}</Th>
                    <Th>{t('prescriptions.medications')}</Th>
                    <Th>{t('prescriptions.prescriber')}</Th>
                    <Th>{t('common.status')}</Th>
                    <Th>{t('common.actions')}</Th>
                  </tr>
                </THead>
                <tbody>
                  {filtered.map((item) => (
                    <tr key={item.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                      <Td className="font-mono text-xs">{item.reference}</Td>
                      <Td className="font-medium">{findName(patients.data, item.patientId)}</Td>
                      <Td>{formatDate(item.date, i18n.language)}</Td>
                      <Td>{item.items.map((entry) => entry.drugName).join(', ')}</Td>
                      <Td>{findName(doctors.data, item.doctorId)}</Td>
                      <Td><StatusTag prescription={item} /></Td>
                      <Td>
                        <div className="flex items-center gap-2">
                          <Link className="text-sm font-medium text-teal-700" to={`/app/prescriptions/${item.id}`}>{t('common.view')}</Link>
                          {canDelete(item) ? <RecordActions onDelete={() => remove(`/prescriptions/${item.id}`)} /> : null}
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
              <MobileCards>
                {filtered.map((item) => (
                  <RecordCard
                    key={item.id}
                    title={findName(patients.data, item.patientId)}
                    meta={<div className="flex flex-wrap items-center gap-2"><span>{item.items.map((entry) => entry.drugName).join(', ')}</span><StatusTag prescription={item} /></div>}
                    action={<div className="flex flex-col items-end gap-2"><Link className="text-sm font-medium text-teal-700" to={`/app/prescriptions/${item.id}`}>{t('common.view')}</Link>{canDelete(item) ? <RecordActions onDelete={() => remove(`/prescriptions/${item.id}`)} /> : null}</div>}
                  />
                ))}
              </MobileCards>
            </>
          )}
        </TabPanel>
        <TabPanel value="drugs">
          <DrugList />
        </TabPanel>
        {canPrescribe || managesPad ? (
          <TabPanel value="pad">
            <PadSettings />
          </TabPanel>
        ) : null}
      </Tabs>
      <Modal wide open={creating} title={t('prescriptions.add')} onClose={() => setCreating(false)}>
        {creating ? (
          <PrescriptionForm
            onDone={(saved) => {
              setCreating(false)
              if (saved) navigate(`/app/prescriptions/${saved.id}`)
            }}
          />
        ) : null}
      </Modal>
    </QueryState>
  )
}
