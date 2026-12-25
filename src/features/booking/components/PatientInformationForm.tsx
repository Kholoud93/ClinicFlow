import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { fieldError } from '../../../utils/forms.ts'
import { useBookingCopy } from '../hooks/use-booking-copy.ts'
import type { BookingPatientValues } from '../types/booking.types.ts'
import { COUNTRIES, EGYPT, flagOf } from '../utils/countries.ts'

const schema = z.object({
  firstName: z.string().trim().min(2, 'min'),
  lastName: z.string().trim().min(2, 'min'),
  phone: z.string().trim().min(8, 'phone'),
  email: z
    .string()
    .trim()
    .refine((value) => value === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), 'email'),
  gender: z.enum(['female', 'male']),
  dateOfBirth: z.string().min(1, 'required'),
  reason: z.string().trim(),
  phoneCountry: z.string().optional(),
  nationality: z.string().optional(),
})
// On the clinic's own site the nationality is asked for too.
const countrySchema = schema.extend({ nationality: z.string().min(1, 'required') })

type PatientInformationFormProps = {
  pending: boolean
  onBack: () => void
  onSubmit: (values: BookingPatientValues) => void
  /** Filled in again when the patient comes back to this step. */
  initialValues?: BookingPatientValues | null
  /** The button's label when the time is picked after this step. */
  submitLabel?: string
  /** Asks for the phone's country key and the nationality (the clinic's own site). */
  withCountry?: boolean
}

export function PatientInformationForm({ pending, onBack, onSubmit, initialValues, submitLabel, withCountry = false }: PatientInformationFormProps) {
  const { t, i18n } = useTranslation()
  const arabic = i18n.language === 'ar'
  const countryName = (code: string) => {
    const country = COUNTRIES.find((item) => item.code === code)
    return country ? (arabic ? country.ar : country.en) : ''
  }
  const { bt, isMentalHealth } = useBookingCopy()
  const form = useForm<BookingPatientValues>({
    resolver: zodResolver(withCountry ? countrySchema : schema),
    defaultValues: initialValues ?? {
      firstName: '',
      lastName: '',
      phone: '',
      email: '',
      gender: 'female',
      dateOfBirth: '',
      reason: '',
      ...(withCountry ? { phoneCountry: EGYPT, nationality: '' } : {}),
    },
  })
  // The phone key follows the nationality until it is chosen by hand.
  const nationality = useWatch({ control: form.control, name: 'nationality' })
  const phoneCountry = useWatch({ control: form.control, name: 'phoneCountry' })
  const [keyChosen, setKeyChosen] = useState(Boolean(initialValues?.phoneCountry && initialValues.phoneCountry !== initialValues.nationality))
  useEffect(() => {
    if (withCountry && nationality && !keyChosen) form.setValue('phoneCountry', nationality)
  }, [form, nationality, withCountry, keyChosen])

  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <p className="text-sm text-slate-500 sm:col-span-2">{t('booking.sourceNote')}</p>
      <Input
        label={t('patients.firstName')}
        error={fieldError(t, form.formState.errors.firstName?.message)}
        required {...form.register('firstName')}
      />
      <Input
        label={t('patients.lastName')}
        error={fieldError(t, form.formState.errors.lastName?.message)}
        required {...form.register('lastName')}
      />
      {withCountry ? (
        <Select
          label={t('booking.nationality')}
          searchable
          options={[{ value: '', label: '' }, ...COUNTRIES.map((item) => ({ value: item.code, label: `${flagOf(item.code)} ${countryName(item.code)}` }))]}
          error={fieldError(t, form.formState.errors.nationality?.message)}
          required
          {...form.register('nationality')}
        />
      ) : null}
      {withCountry ? (
        <div className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-slate-700 dark:text-slate-200">{t('common.phone')}<span className="ms-0.5 text-rose-600" aria-hidden>*</span></span>
          <div className="flex gap-2" dir="ltr">
            <div className="w-36 shrink-0">
              <Select
                label={t('booking.phoneKey')}
                hideLabel
                searchable
                options={COUNTRIES.map((item) => ({ value: item.code, label: `${flagOf(item.code)} +${item.dial} ${countryName(item.code)}` }))}
                {...form.register('phoneCountry', { onChange: () => setKeyChosen(true) })}
                value={phoneCountry ?? EGYPT}
              />
            </div>
            <div className="min-w-0 flex-1">
              <Input
                label={t('common.phone')}
                hideLabel
                type="tel"
                inputMode="tel"
                error={fieldError(t, form.formState.errors.phone?.message)}
                required {...form.register('phone')}
              />
            </div>
          </div>
        </div>
      ) : (
        <Input
          label={t('common.phone')}
          error={fieldError(t, form.formState.errors.phone?.message)}
          required {...form.register('phone')}
        />
      )}
      <Input
        label={t('booking.emailOptional')}
        type="email"
        error={fieldError(t, form.formState.errors.email?.message)}
        {...form.register('email')}
      />
      <Select
        label={t('common.gender')}
        options={[
          { value: 'female', label: t('common.female') },
          { value: 'male', label: t('common.male') },
        ]}
        required {...form.register('gender')}
      />
      <Input
        label={t('patients.dateOfBirth')}
        type="date"
        confirmDate
        error={fieldError(t, form.formState.errors.dateOfBirth?.message)}
        required {...form.register('dateOfBirth')}
      />
      <div className="sm:col-span-2">
        <Textarea label={bt('reasonOptional')} {...form.register('reason')} />
        {isMentalHealth ? (
          <p className="mt-1.5 text-xs text-slate-500">{t('booking.mentalHealth.reasonHint')}</p>
        ) : null}
      </div>
      <div className="flex justify-between gap-2 sm:col-span-2">
        <Button type="button" variant="secondary" onClick={onBack}>
          {t('common.back')}
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? t('common.saving') : submitLabel ?? t('booking.confirm')}
        </Button>
      </div>
    </form>
  )
}
