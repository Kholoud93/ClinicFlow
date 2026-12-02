import { useTranslation } from 'react-i18next'
import { SearchInput } from '../../../components/common/SearchInput.tsx'
import { Select } from '../../../components/ui/Select.tsx'

type PatientFiltersProps = {
  search: string
  status: string
  onSearch: (value: string) => void
  onStatus: (value: string) => void
}

export function PatientFilters({ search, status, onSearch, onStatus }: PatientFiltersProps) {
  const { t } = useTranslation()

  return (
    <div className="mb-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_220px]">
      <SearchInput label={t('patients.search')} placeholder={t('patients.search')} value={search} onChange={onSearch} />
      <Select
        label={t('common.status')}
        hideLabel
        value={status}
        options={[
          { value: 'all', label: t('common.all') },
          { value: 'active', label: t('common.active') },
          { value: 'inactive', label: t('common.inactive') },
        ]}
        onChange={(event) => onStatus(event.target.value)}
      />
    </div>
  )
}
