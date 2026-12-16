import { Plus, Search, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../components/ui/Button.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { controlClass } from '../../../components/ui/styles.ts'
import type { Department } from '../../../types/department.types.ts'
import type { PlatformSpecialtyInput } from '../../../types/platform.types.ts'
import { cn } from '../../../utils/cn.ts'
import { FIXED_PRESET_NAMES, SPECIALTY_GROUPS } from '../admin-data.ts'
import { foldText } from '../../../utils/search-text.ts'

type Props = {
  departments: Department[]
  value: PlatformSpecialtyInput[]
  onChange: (next: PlatformSpecialtyInput[]) => void
  custom: string
  onCustomChange: (value: string) => void
  customDepartment: Department
  onCustomDepartmentChange: (value: Department) => void
  error?: string
}

/** A grouped checklist of common specialties, with search and as many custom ones as needed. */
export function SpecialtyPicker({ departments, value, onChange, custom, onCustomChange, customDepartment, onCustomDepartmentChange, error }: Props) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const term = foldText(search)
  const selected = new Set(value.map((item) => item.name.toLowerCase()))

  const groups = SPECIALTY_GROUPS
    .filter((group) => departments.includes(group.department))
    .map((group) => ({
      ...group,
      options: group.items
        .map((key) => ({ key, label: t(`admin.presets.${key}`), name: FIXED_PRESET_NAMES[key] ?? t(`admin.presets.${key}`) }))
        .filter((option) => !term || foldText(option.label).includes(term) || foldText(option.name).includes(term)),
    }))
    .filter((group) => group.options.length > 0)

  const presetNames = new Set(SPECIALTY_GROUPS.flatMap((group) => group.items.map((key) => (FIXED_PRESET_NAMES[key] ?? t(`admin.presets.${key}`)).toLowerCase())))
  const customItems = value.filter((item) => !presetNames.has(item.name.toLowerCase()))

  function toggle(name: string, department: Department) {
    if (selected.has(name.toLowerCase())) {
      onChange(value.filter((item) => item.name.toLowerCase() !== name.toLowerCase()))
    } else {
      onChange([...value, { name, department }])
    }
  }

  function addCustom() {
    const name = custom.trim()
    if (name.length < 2) return
    if (!selected.has(name.toLowerCase())) onChange([...value, { name, department: customDepartment }])
    onCustomChange('')
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="relative block w-full sm:w-72">
          <span className="sr-only">{t('admin.searchSpecialties')}</span>
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('admin.searchSpecialties')}
            className={cn(controlClass, 'ps-9')}
          />
        </label>
        <p className="text-sm text-slate-500">{t('admin.specialtiesPicked', { count: value.length })}</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map((group) => (
          <fieldset key={group.key} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
            <legend className="px-1 text-sm font-semibold text-slate-700 dark:text-slate-200">{t(`admin.specialtyGroups.${group.key}`)}</legend>
            <div className="grid gap-1 sm:grid-cols-2">
              {group.options.map((option) => {
                const checked = selected.has(option.name.toLowerCase())
                return (
                  <label
                    key={option.key}
                    className={cn(
                      'flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm',
                      checked ? 'bg-teal-50 text-teal-900 dark:bg-teal-950 dark:text-teal-100' : 'hover:bg-slate-50 dark:hover:bg-slate-800',
                    )}
                  >
                    <input type="checkbox" className="h-4 w-4 accent-teal-600" checked={checked} onChange={() => toggle(option.name, group.department)} />
                    {option.label}
                  </label>
                )
              })}
            </div>
          </fieldset>
        ))}
        {groups.length === 0 ? <p className="text-sm text-slate-500">{t('admin.noSpecialtyMatch')}</p> : null}
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{t('admin.customSpecialties')}</p>
        {customItems.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {customItems.map((item) => (
              <li key={item.name} className="flex items-center gap-1 rounded-xl border border-teal-600 bg-teal-50 py-1 ps-3 pe-1 text-sm text-teal-900 dark:border-teal-400 dark:bg-teal-950 dark:text-teal-100">
                {item.name}
                <button
                  type="button"
                  className="rounded-lg p-1 hover:bg-teal-100 dark:hover:bg-teal-900"
                  aria-label={t('admin.removeSpecialty', { name: item.name })}
                  onClick={() => toggle(item.name, item.department)}
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-wrap items-end gap-2">
          <label className="block min-w-48 flex-1">
            <span className="sr-only">{t('admin.customSpecialty')}</span>
            <input
              value={custom}
              onChange={(event) => onCustomChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  addCustom()
                }
              }}
              placeholder={t('admin.customSpecialtyPlaceholder')}
              className={controlClass}
            />
          </label>
          {departments.length > 1 ? (
            <div className="min-w-40">
              <Select
                label={t('departments.label')}
                value={customDepartment}
                onChange={(event) => onCustomDepartmentChange(event.target.value as Department)}
                options={departments.map((item) => ({ value: item, label: t(`departments.${item}`) }))}
              />
            </div>
          ) : null}
          <Button type="button" variant="secondary" onClick={addCustom} disabled={custom.trim().length < 2}>
            <Plus className="h-4 w-4" aria-hidden />
            {t('common.add')}
          </Button>
        </div>
      </div>
      {error ? <p className="text-sm text-rose-600">{error}</p> : null}
    </div>
  )
}
