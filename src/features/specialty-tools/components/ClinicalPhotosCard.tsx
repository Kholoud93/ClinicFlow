import { ImagePlus, Trash2 } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog.tsx'
import { DateField } from '../../../components/ui/DateField.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Modal } from '../../../components/ui/Modal.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useAddPhoto, useClinicalPhotos, usePhotoImage, useRemovePhoto } from '../../../hooks/use-specialty-tools.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { photoStages, type ClinicalPhoto, type PhotoStage } from '../../../types/specialty-tools.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, todayIso } from '../../../utils/formatDate.ts'
import { resizeImage } from '../../../utils/resize-image.ts'

const stageStyle: Record<PhotoStage, string> = {
  before: 'bg-slate-800/80 text-white',
  progress: 'bg-sky-700/85 text-white',
  after: 'bg-teal-700/90 text-white',
}

/** A clinical photo, fetched with the signed-in member's token (never a public URL). */
function PhotoImage({ photo, className }: { photo: ClinicalPhoto; className?: string }) {
  const { t, i18n } = useTranslation()
  const image = usePhotoImage(photo.id)
  const url = useMemo(() => (image.data ? URL.createObjectURL(image.data) : ''), [image.data])
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url)
  }, [url])
  const alt = `${photo.area || t('tools.photos.noArea')} · ${t(`tools.photos.stage.${photo.stage}`)} · ${formatDate(photo.takenOn, i18n.language)}`
  return url ? (
    <img src={url} alt={alt} className={cn('object-cover', className)} />
  ) : (
    <div role="img" aria-label={alt} className={cn('animate-pulse bg-slate-200 dark:bg-slate-800', className)} />
  )
}

function StageTag({ photo }: { photo: ClinicalPhoto }) {
  const { t, i18n } = useTranslation()
  return (
    <span className={cn('absolute start-1.5 top-1.5 rounded px-1.5 py-0.5 text-[11px] font-medium', stageStyle[photo.stage])}>
      {t(`tools.photos.stage.${photo.stage}`)} · {formatDate(photo.takenOn, i18n.language)}
    </span>
  )
}

function UploadForm({ patientId, areas, onDone }: { patientId: string; areas: string[]; onDone: () => void }) {
  const { t } = useTranslation()
  const add = useAddPhoto()
  const listId = useId()
  const [file, setFile] = useState<File | null>(null)
  const [area, setArea] = useState(areas[0] ?? '')
  const [stage, setStage] = useState<PhotoStage>('before')
  const [takenOn, setTakenOn] = useState(todayIso())
  const [notes, setNotes] = useState('')
  const [preparing, setPreparing] = useState(false)

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!file) return
        setPreparing(true)
        try {
          const image = await resizeImage(file)
          await add.mutateAsync({ patientId, area: area.trim(), stage, takenOn, notes: notes.trim(), image })
          toast.success(t('tools.photos.saved'))
          onDone()
        } catch (error) {
          toast.error(getApiErrorMessage(error, t('tools.photos.failed')))
        } finally {
          setPreparing(false)
        }
      }}
    >
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-slate-700 dark:text-slate-200">{t('tools.photos.file')}</span>
        <input
          type="file"
          accept="image/*"
          required
          className="text-sm file:me-3 file:rounded-lg file:border-0 file:bg-teal-50 file:px-3 file:py-2 file:text-teal-800 dark:file:bg-teal-950 dark:file:text-teal-200"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </label>
      <Input label={t('tools.photos.area')} placeholder={t('tools.photos.areaPlaceholder')} list={listId} maxLength={80} value={area} onChange={(event) => setArea(event.target.value)} />
      <datalist id={listId}>
        {areas.map((item) => <option key={item} value={item} />)}
      </datalist>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label={t('tools.photos.stageLabel')}
          value={stage}
          options={photoStages.map((value) => ({ value, label: t(`tools.photos.stage.${value}`) }))}
          onChange={(event) => setStage(event.target.value as PhotoStage)}
        />
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-slate-700 dark:text-slate-200">{t('tools.takenOn')}</span>
          <DateField aria-label={t('tools.takenOn')} value={takenOn} max={todayIso()} required onChange={(event) => setTakenOn(event.target.value)} />
        </label>
      </div>
      <Input label={t('common.notes')} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <p className="text-xs text-slate-500">{t('tools.photos.privacy')}</p>
      <div className="flex justify-end">
        <Button type="submit" disabled={!file || preparing}>{preparing ? t('tools.photos.uploading') : t('common.save')}</Button>
      </div>
    </form>
  )
}

/** Before / during / after photos, grouped by area, with a side-by-side comparison. */
export function ClinicalPhotosCard({ patientId }: { patientId: string }) {
  const { t, i18n } = useTranslation()
  const photos = useClinicalPhotos(patientId)
  const remove = useRemovePhoto()
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<ClinicalPhoto | null>(null)
  const [deleting, setDeleting] = useState<ClinicalPhoto | null>(null)
  const items = photos.data ?? []
  const areas = [...new Set(items.map((photo) => photo.area))]

  return (
    <section className={cn(cardClass, 'p-5')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{t('tools.photos.title')}</h2>
          <p className="mt-1 text-sm text-slate-500">{t('tools.photos.hint')}</p>
        </div>
        <Button variant="secondary" onClick={() => setAdding(true)}>
          <ImagePlus className="me-2 size-4" aria-hidden />
          {t('tools.photos.add')}
        </Button>
      </div>

      {photos.isError ? <p className="mt-4 text-sm text-red-600">{t('common.errorMessage')}</p> : null}
      {photos.isSuccess && !items.length ? <p className="mt-4 text-sm text-slate-500">{t('tools.photos.empty')}</p> : null}

      <div className="mt-4 space-y-6">
        {areas.map((area) => {
          // Oldest first, so the strip reads as the course of treatment.
          const inArea = items.filter((photo) => photo.area === area).reverse()
          const before = inArea.find((photo) => photo.stage === 'before')
          const after = [...inArea].reverse().find((photo) => photo.stage === 'after')
          return (
            <div key={area || '-'}>
              <h3 className="text-sm font-semibold">{area || t('tools.photos.noArea')}</h3>
              {before && after ? (
                <div className="mt-2 grid max-w-2xl grid-cols-2 gap-2">
                  {[before, after].map((photo) => (
                    <button key={photo.id} type="button" className="relative overflow-hidden rounded-xl" onClick={() => setOpen(photo)}>
                      <PhotoImage photo={photo} className="aspect-[4/5] w-full" />
                      <StageTag photo={photo} />
                    </button>
                  ))}
                </div>
              ) : null}
              <ul className="mt-2 flex gap-2 overflow-x-auto pb-1">
                {inArea.map((photo) => (
                  <li key={photo.id} className="shrink-0">
                    <button type="button" className="relative block overflow-hidden rounded-lg" onClick={() => setOpen(photo)}>
                      <PhotoImage photo={photo} className="size-24" />
                      <span className={cn('absolute inset-x-0 bottom-0 px-1 py-0.5 text-center text-[10px]', stageStyle[photo.stage])}>
                        {t(`tools.photos.stage.${photo.stage}`)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>

      <Modal open={adding} title={t('tools.photos.add')} onClose={() => setAdding(false)}>
        {adding ? <UploadForm patientId={patientId} areas={areas.filter(Boolean)} onDone={() => setAdding(false)} /> : null}
      </Modal>

      <Modal open={open !== null} wide title={open ? `${open.area || t('tools.photos.noArea')} · ${t(`tools.photos.stage.${open.stage}`)}` : ''} onClose={() => setOpen(null)}>
        {open ? (
          <div className="space-y-3">
            <PhotoImage photo={open} className="max-h-[70vh] w-full rounded-lg !object-contain" />
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {formatDate(open.takenOn, i18n.language)}
              {open.addedByName ? ` · ${open.addedByName}` : ''}
              {open.notes ? ` · ${open.notes}` : ''}
            </p>
            <div className="flex justify-end">
              <Button variant="danger" onClick={() => setDeleting(open)}>
                <Trash2 className="me-2 size-4" aria-hidden />
                {t('common.delete')}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title={t('tools.photos.deleteTitle')}
        message={t('tools.photos.deleteMessage')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return
          remove.mutate(deleting.id, {
            onSuccess: () => {
              toast.success(t('tools.photos.deleted'))
              setDeleting(null)
              setOpen(null)
            },
            onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
          })
        }}
      />
    </section>
  )
}
