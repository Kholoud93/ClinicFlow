import { CheckCircle2, FileText, UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { Textarea } from '../../../components/ui/Textarea.tsx'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { cvType, jobApplicationsApi } from '../../../services/job-applications-api.ts'

const positions = ['psychiatrist', 'psychologist', 'reception'] as const
const CV_MAX_BYTES = 5 * 1024 * 1024

/** The site's invitation to join the clinic's team: details and a CV, read by the owner in the system. */
export function HamzaJoinTeam({ slug }: { slug: string }) {
  const { t } = useTranslation()
  const copy = (key: string) => t(`booking.hamza.join.${key}`)
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [values, setValues] = useState({ fullName: '', phone: '', email: '', position: '', message: '' })
  const [file, setFile] = useState<File | null>(null)
  const set = (field: keyof typeof values) => (event: { target: { value: string } }) => setValues((current) => ({ ...current, [field]: event.target.value }))

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (values.fullName.trim().length < 2 || values.phone.replace(/\D/g, '').length < 8 || !values.position) return setError(copy('missing'))
    if (!file || !cvType(file)) return setError(copy('cvType'))
    if (file.size > CV_MAX_BYTES) return setError(copy('cvSize'))
    setSending(true)
    try {
      await jobApplicationsApi.apply(slug, { ...values, position: copy(`positions.${values.position}`), file })
      setSent(true)
    } catch (failure) {
      setError(getApiErrorMessage(failure, copy('failed')))
    } finally {
      setSending(false)
    }
  }

  return (
    <section id="join" className="scroll-mt-24 mx-auto max-w-6xl px-4 py-14">
      <div className="overflow-hidden rounded-[1.75rem] bg-[#1c1608] p-4 text-white sm:p-10">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/10 text-[#e6b422]">
              <UserPlus className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <h2 className="text-3xl font-semibold">{copy('title')}</h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/75">{copy('lead')}</p>
            </div>
          </div>
          {!open && !sent ? (
            <button type="button" className="shrink-0 rounded-full bg-[#e6b422] px-6 py-3 text-sm font-semibold text-[#1c1608] transition hover:bg-[#f0c53a]" onClick={() => setOpen(true)}>
              {copy('apply')}
            </button>
          ) : null}
        </div>

        {sent ? (
          <div className="mt-8 flex items-start gap-3 rounded-2xl bg-white/10 p-5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#e6b422]" aria-hidden />
            <div>
              <p className="font-semibold">{copy('sentTitle')}</p>
              <p className="mt-1 text-sm text-white/75">{copy('sentBody')}</p>
            </div>
          </div>
        ) : open ? (
          <form className="mt-8 grid min-w-0 grid-cols-1 gap-4 rounded-2xl bg-[#fffdf8] p-4 text-[#1c1608] sm:grid-cols-2 sm:p-6 [&>*]:min-w-0" onSubmit={submit} noValidate>
            <Input label={copy('fullName')} required value={values.fullName} onChange={set('fullName')} />
            <Input label={copy('phone')} type="tel" inputMode="tel" dir="ltr" required value={values.phone} onChange={set('phone')} />
            <Input label={copy('email')} type="email" dir="ltr" value={values.email} onChange={set('email')} />
            <Select
              label={copy('position')}
              required
              value={values.position}
              options={[{ value: '', label: '' }, ...positions.map((item) => ({ value: item, label: copy(`positions.${item}`) }))]}
              onChange={set('position')}
            />
            <div className="sm:col-span-2">
              <Textarea label={copy('message')} value={values.message} maxLength={1000} onChange={set('message')} />
            </div>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-[#d9c48a] bg-[#fbf6ea] p-4 text-sm sm:col-span-2">
              <FileText className="h-5 w-5 shrink-0 text-[#a67c12]" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{copy('cv')}<span className="ms-0.5 text-rose-600" aria-hidden>*</span></span>
                <span className="block break-words text-[#5c4a28]">{file ? file.name : copy('cvPick')}</span>
              </span>
              <input
                type="file"
                className="sr-only"
                accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
            </label>
            {error ? <p className="text-sm text-rose-700 sm:col-span-2" role="alert">{error}</p> : null}
            <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
              <Button type="submit" disabled={sending}>{sending ? t('common.saving') : copy('send')}</Button>
            </div>
          </form>
        ) : null}
      </div>
    </section>
  )
}
