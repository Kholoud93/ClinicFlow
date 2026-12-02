import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useAuth } from '../../auth/use-auth.ts'
import { cn } from '../../../utils/cn.ts'
import { fieldError } from '../../../utils/forms.ts'

const schema = z.object({
  name: z.string().trim().min(2, 'min'),
  email: z.string().trim().email('email'),
  currentPassword: z.string(),
  newPassword: z.string(),
})

export function ProfileSettings() {
  const { t } = useTranslation()
  const { session, updateSession } = useAuth()
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: session?.name ?? '',
      email: session?.email ?? '',
      currentPassword: '',
      newPassword: '',
    },
  })

  return (
    <section className={cn(cardClass, 'p-5')}>
      <h2 className="text-base font-semibold">{t('settings.account')}</h2>
      <p className="mt-1 text-sm text-slate-500">{t('settings.passwordHint')}</p>
      <form
        className="mt-4 space-y-4"
        onSubmit={form.handleSubmit((values) => {
          updateSession({ name: values.name, email: values.email })
          toast.success(t('settings.accountSaved'))
          form.reset({ ...values, currentPassword: '', newPassword: '' })
        })}
        noValidate
      >
        <Input label={t('settings.yourName')} error={fieldError(t, form.formState.errors.name?.message)} {...form.register('name')} />
        <Input label={t('common.email')} type="email" error={fieldError(t, form.formState.errors.email?.message)} {...form.register('email')} />
        <Input label={t('settings.currentPassword')} type="password" {...form.register('currentPassword')} />
        <Input label={t('settings.newPassword')} type="password" {...form.register('newPassword')} />
        <Button type="submit">{t('common.save')}</Button>
      </form>
    </section>
  )
}
