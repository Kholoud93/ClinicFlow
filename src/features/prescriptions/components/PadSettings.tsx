import { ImageUp, Trash2 } from 'lucide-react'
import { useRef, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import {
  useCanPrescribe,
  useCurrentClinic,
  useMyClinicianProfile,
  usePadImage,
  usePadMutation,
  usePrescriptionPad,
} from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { clinicApi } from '../../../services/clinic-api.ts'
import { formatDate } from '../../../utils/formatDate.ts'
import { imageDataUrl } from '../../../utils/image.ts'
import { PadSheet } from './PadSheet.tsx'

/** A file button: picks one image and hands it over. */
function ImagePicker({ label, onPick, disabled }: { label: string; onPick: (file: File) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  function picked(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onPick(file)
  }
  return (
    <>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={picked} />
      <Button variant="secondary" disabled={disabled} onClick={() => input.current?.click()}>
        <ImageUp className="size-4" aria-hidden />
        {label}
      </Button>
    </>
  )
}

/** The clinic's prescription pad: its background and each doctor's signature, with a full-page preview. */
export function PadSettings() {
  const { t } = useTranslation()
  const pad = usePrescriptionPad()
  const clinic = useCurrentClinic()
  const me = useMyClinicianProfile()
  const canPrescribe = useCanPrescribe()
  const manages = ['owner', 'admin'].includes(clinic.data?.myRole ?? '')
  const background = usePadImage('background', pad.data?.background)
  const myId = me.data?.id ?? ''
  const signature = usePadImage(`signatures/${myId}`, myId ? pad.data?.signatures[myId] : null)

  const saveBackground = usePadMutation((image: string) => clinicApi.savePadBackground(image))
  const removeBackground = usePadMutation(() => clinicApi.removePadBackground())
  const saveSignature = usePadMutation((image: string) => clinicApi.saveSignature(image))
  const removeSignature = usePadMutation(() => clinicApi.removeSignature())
  const busy = saveBackground.isPending || removeBackground.isPending || saveSignature.isPending || removeSignature.isPending

  function report(done: string) {
    return {
      onSuccess: () => toast.success(done),
      onError: (error: unknown) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
    }
  }

  async function upload(file: File, maxSide: number, save: (image: string) => void) {
    try {
      save(await imageDataUrl(file, maxSide))
    } catch {
      toast.error(t('pad.badImage'))
    }
  }

  const sample = {
    name: t('pad.sample.name'),
    date: formatDate(new Date().toISOString().slice(0, 10), 'en'),
    diagnosis: t('pad.sample.diagnosis'),
    notes: t('pad.sample.notes'),
    items: [
      { drugName: 'Sertraline', strength: '50 mg', form: 'Tablet', dose: t('pad.sample.dose'), frequency: t('pad.sample.frequency'), duration: t('pad.sample.duration'), instructions: '' },
      { drugName: 'Clonazepam', strength: '0.5 mg', form: 'Tablet', dose: t('pad.sample.dose'), frequency: t('pad.sample.night'), duration: t('pad.sample.duration'), instructions: '' },
    ],
  }

  return (
    <QueryState isLoading={pad.isLoading} isError={pad.isError} onRetry={() => void pad.refetch()}>
      <div className="space-y-4">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2">
          {manages ? (
            <>
              <ImagePicker
                label={pad.data?.background ? t('pad.changeBackground') : t('pad.uploadBackground')}
                disabled={busy}
                onPick={(file) => void upload(file, 1800, (image) => saveBackground.mutate(image, report(t('pad.saved'))))}
              />
              {pad.data?.background ? (
                <Button variant="secondary" disabled={busy} onClick={() => removeBackground.mutate(undefined, report(t('pad.removed')))}>
                  <Trash2 className="size-4" aria-hidden />
                  {t('pad.removeBackground')}
                </Button>
              ) : null}
            </>
          ) : null}
          {canPrescribe && myId ? (
            <>
              <ImagePicker
                label={signature ? t('pad.changeSignature') : t('pad.uploadSignature')}
                disabled={busy}
                onPick={(file) => void upload(file, 800, (image) => saveSignature.mutate(image, report(t('pad.saved'))))}
              />
              {signature ? (
                <Button variant="secondary" disabled={busy} onClick={() => removeSignature.mutate(undefined, report(t('pad.removed')))}>
                  <Trash2 className="size-4" aria-hidden />
                  {t('pad.removeSignature')}
                </Button>
              ) : null}
            </>
          ) : null}
        </div>

        {background && pad.data ? (
          <PadSheet background={background} layout={pad.data.layout} values={sample} signature={signature || undefined} />
        ) : (
          <div className="mx-auto flex aspect-[210/297] w-full max-w-3xl items-center justify-center rounded-xl border-2 border-dashed border-slate-300 text-sm text-slate-500 dark:border-slate-700">
            {pad.data?.background ? t('common.loading') : t('pad.noBackground')}
          </div>
        )}
      </div>
    </QueryState>
  )
}
