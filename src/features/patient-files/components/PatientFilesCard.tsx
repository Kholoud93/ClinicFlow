import { FileImage, FileText, Trash2, Upload } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog.tsx'
import { DateField } from '../../../components/ui/DateField.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useAddPatientFile, usePatientFiles, useRemovePatientFile } from '../../../hooks/use-patient-files.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { patientFilesApi } from '../../../services/patient-files-api.ts'
import { fileCategories, type FileCategory, type PatientFile } from '../../../types/patient-file.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, todayIso } from '../../../utils/formatDate.ts'
import { resizeImage } from '../../../utils/resize-image.ts'

const MAX_BYTES = 5 * 1024 * 1024

function readableSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** Opens the file in a new tab. The tab is opened first, so the browser doesn't block it as a pop-up. */
async function openFile(file: PatientFile, failed: string) {
  const tab = window.open('', '_blank')
  try {
    const blob = await patientFilesApi.content(file.id)
    const url = URL.createObjectURL(new Blob([blob], { type: file.contentType }))
    if (tab) tab.location.href = url
    else window.location.href = url
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (error) {
    tab?.close()
    toast.error(getApiErrorMessage(error, failed))
  }
}

function UploadForm({ patientId, onDone }: { patientId: string; onDone: () => void }) {
  const { t } = useTranslation()
  const add = useAddPatientFile()
  const [file, setFile] = useState<File | null>(null)
  const [category, setCategory] = useState<FileCategory>('lab')
  const [title, setTitle] = useState('')
  const [documentDate, setDocumentDate] = useState(todayIso())
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!file) return
        setSaving(true)
        try {
          // Photos of papers are shrunk (still readable); PDFs go as they are.
          const body = file.type.startsWith('image/') ? await resizeImage(file, 2200, 0.85) : file
          if (body.size > MAX_BYTES) {
            toast.error(t('patientFiles.tooLarge'))
            return
          }
          await add.mutateAsync({ patientId, category, title: title.trim(), documentDate, notes: notes.trim(), fileName: file.name, file: body })
          toast.success(t('patientFiles.saved'))
          onDone()
        } catch (error) {
          toast.error(getApiErrorMessage(error, t('patientFiles.failed')))
        } finally {
          setSaving(false)
        }
      }}
    >
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-slate-700 dark:text-slate-200">{t('patientFiles.file')}</span>
        <input
          type="file"
          accept="application/pdf,image/*"
          required
          className="text-sm file:me-3 file:rounded-lg file:border-0 file:bg-teal-50 file:px-3 file:py-2 file:text-teal-800 dark:file:bg-teal-950 dark:file:text-teal-200"
          onChange={(event) => {
            const chosen = event.target.files?.[0] ?? null
            setFile(chosen)
            if (chosen && !title) setTitle(chosen.name.replace(/\.[^.]+$/, '').slice(0, 120))
          }}
        />
        <span className="text-xs text-slate-500">{t('patientFiles.fileHint')}</span>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label={t('patientFiles.category')}
          value={category}
          options={fileCategories.map((value) => ({ value, label: t(`patientFiles.categories.${value}`) }))}
          onChange={(event) => setCategory(event.target.value as FileCategory)}
        />
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-slate-700 dark:text-slate-200">{t('patientFiles.documentDate')}</span>
          <DateField aria-label={t('patientFiles.documentDate')} value={documentDate} max={todayIso()} required onChange={(event) => setDocumentDate(event.target.value)} />
        </label>
      </div>
      <Input label={t('patientFiles.title')} placeholder={t('patientFiles.titlePlaceholder')} required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} />
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <div className="flex justify-end">
        <Button type="submit" disabled={!file || !title.trim() || saving}>{saving ? t('patientFiles.uploading') : t('common.save')}</Button>
      </div>
    </form>
  )
}

/** Lab results, scans, reports and referral letters kept on the patient's file. */
export function PatientFilesCard({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation()
  const files = usePatientFiles(patientId)
  const remove = useRemovePatientFile()
  const [adding, setAdding] = useState(false)
  const [filter, setFilter] = useState<FileCategory | 'all'>('all')
  const [deleting, setDeleting] = useState<PatientFile | null>(null)
  const items = files.data ?? []
  const present = fileCategories.filter((category) => items.some((item) => item.category === category))
  const shown = filter === 'all' ? items : items.filter((item) => item.category === filter)

  return (
    <section className={cn(cardClass, 'p-5')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{t('patientFiles.heading')}</h2>
          <p className="mt-1 text-sm text-slate-500">{t('patientFiles.hint')}</p>
        </div>
        <Button variant="secondary" onClick={() => setAdding(true)}>
          <Upload className="me-2 size-4" aria-hidden />
          {t('patientFiles.add')}
        </Button>
      </div>

      {present.length > 1 ? (
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={t('patientFiles.category')}>
          {(['all', ...present] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium',
                filter === value ? 'border-teal-600 bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200' : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300',
              )}
            >
              {value === 'all' ? t('patientFiles.all') : t(`patientFiles.categories.${value}`)}
            </button>
          ))}
        </div>
      ) : null}

      {files.isError ? <p className="mt-4 text-sm text-red-600">{t('common.errorMessage')}</p> : null}
      {files.isSuccess && !items.length ? <p className="mt-4 text-sm text-slate-500">{t('patientFiles.empty')}</p> : null}

      <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
        {shown.map((file) => {
          const Icon = file.contentType === 'application/pdf' ? FileText : FileImage
          return (
            <li key={file.id} className="flex items-center gap-3 py-3">
              <Icon className="size-8 shrink-0 text-teal-700" aria-hidden />
              <button type="button" className="min-w-0 flex-1 text-start" onClick={() => void openFile(file, t('patientFiles.openFailed'))}>
                <span className="block truncate text-sm font-medium text-teal-800 hover:underline dark:text-teal-300"><bdi>{file.title}</bdi></span>
                <span className="block text-xs text-slate-500">
                  {t(`patientFiles.categories.${file.category}`)} · {formatDate(file.documentDate, i18n.language)} · <span dir="ltr">{readableSize(file.size)}</span>
                  {file.addedByName ? <> · <bdi>{file.addedByName}</bdi></> : null}
                </span>
                {file.notes ? <span className="mt-0.5 block text-xs text-slate-600 dark:text-slate-300"><bdi>{file.notes}</bdi></span> : null}
              </button>
              <Button variant="ghost" size="sm" aria-label={t('common.delete')} onClick={() => setDeleting(file)}>
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </li>
          )
        })}
      </ul>

      <Modal open={adding} title={t('patientFiles.add')} onClose={() => setAdding(false)}>
        {adding ? <UploadForm patientId={patientId} onDone={() => setAdding(false)} /> : null}
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title={t('patientFiles.deleteTitle')}
        message={t('patientFiles.deleteMessage', { title: deleting?.title ?? '' })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success(t('patientFiles.deleted'))
              setDeleting(null)
            },
            onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
          })
        }}
      />
    </section>
  )
}
