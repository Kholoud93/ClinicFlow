import { ImageUp, Trash2 } from 'lucide-react'
import { useRef, useState, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { QueryState } from '../../../components/shared/QueryState.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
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
import type { PadLayout } from '../../../types/prescription.types.ts'
import { formatDate } from '../../../utils/formatDate.ts'
import { imageDataUrl } from '../../../utils/image.ts'
import { PadSheet } from './PadSheet.tsx'

type Spot = keyof PadLayout
const SPOTS: Spot[] = ['name', 'date', 'diagnosis', 'notes', 'body', 'signature']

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

/** The clinic's prescription pad: its background, where each value is written, and each doctor's signature. */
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
  const [draft, setDraft] = useState<PadLayout | null>(null)
  const layout = draft ?? pad.data?.layout

  const saveBackground = usePadMutation((image: string) => clinicApi.savePadBackground(image))
  const removeBackground = usePadMutation(() => clinicApi.removePadBackground())
  const saveLayout = usePadMutation((value: PadLayout) => clinicApi.savePadLayout(value))
  const saveSignature = usePadMutation((image: string) => clinicApi.saveSignature(image))
  const removeSignature = usePadMutation(() => clinicApi.removeSignature())
  const busy = saveBackground.isPending || removeBackground.isPending || saveLayout.isPending || saveSignature.isPending || removeSignature.isPending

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

  function move(spot: Spot, key: 'x' | 'y' | 'w' | 'h', value: string) {
    if (!layout) return
    const number = Number(value)
    if (!Number.isFinite(number)) return
    setDraft({ ...layout, [spot]: { ...layout[spot], [key]: Math.min(100, Math.max(0, number)) } })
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
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          {background && layout ? (
            <PadSheet background={background} layout={layout} values={sample} signature={signature || undefined} />
          ) : (
            <div className="mx-auto flex aspect-[210/297] w-full max-w-3xl items-center justify-center rounded-xl border-2 border-dashed border-slate-300 text-sm text-slate-500 dark:border-slate-700">
              {pad.data?.background ? t('common.loading') : t('pad.noBackground')}
            </div>
          )}
        </div>

        <aside className="space-y-4">
          {manages ? (
            <section className={`${cardClass} space-y-3 p-4`}>
              <h2 className="font-semibold">{t('pad.background')}</h2>
              <div className="flex flex-wrap gap-2">
                <ImagePicker
                  label={pad.data?.background ? t('pad.change') : t('pad.upload')}
                  disabled={busy}
                  onPick={(file) => void upload(file, 1800, (image) => saveBackground.mutate(image, report(t('pad.saved'))))}
                />
                {pad.data?.background ? (
                  <Button variant="secondary" disabled={busy} onClick={() => removeBackground.mutate(undefined, report(t('pad.removed')))}>
                    <Trash2 className="size-4" aria-hidden />
                    {t('pad.remove')}
                  </Button>
                ) : null}
              </div>
            </section>
          ) : null}

          {canPrescribe && myId ? (
            <section className={`${cardClass} space-y-3 p-4`}>
              <h2 className="font-semibold">{t('pad.signature')}</h2>
              {signature ? <img src={signature} alt={t('pad.signature')} className="mx-auto max-h-32 w-auto rounded bg-white" /> : null}
              <div className="flex flex-wrap gap-2">
                <ImagePicker
                  label={signature ? t('pad.change') : t('pad.upload')}
                  disabled={busy}
                  onPick={(file) => void upload(file, 800, (image) => saveSignature.mutate(image, report(t('pad.saved'))))}
                />
                {signature ? (
                  <Button variant="secondary" disabled={busy} onClick={() => removeSignature.mutate(undefined, report(t('pad.removed')))}>
                    <Trash2 className="size-4" aria-hidden />
                    {t('pad.remove')}
                  </Button>
                ) : null}
              </div>
            </section>
          ) : null}

          {manages && pad.data?.background && layout ? (
            <section className={`${cardClass} space-y-4 p-4`}>
              <h2 className="font-semibold">{t('pad.positions')}</h2>
              {SPOTS.map((spot) => {
                const values = layout[spot] as Record<string, number>
                const keys = (['x', 'y', 'w', 'h'] as const).filter((key) => key in values)
                return (
                  <fieldset key={spot} className="space-y-2">
                    <legend className="text-sm font-medium">{t(`pad.spot.${spot}`)}</legend>
                    <div className="grid grid-cols-2 gap-2">
                      {keys.map((key) => (
                        <Input
                          key={key}
                          label={t(`pad.axis.${key}`)}
                          type="number"
                          step={0.5}
                          min={0}
                          max={100}
                          dir="ltr"
                          value={values[key]}
                          onChange={(event) => move(spot, key, event.target.value)}
                        />
                      ))}
                    </div>
                  </fieldset>
                )
              })}
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={busy || !draft}
                  onClick={() => draft && saveLayout.mutate(draft, { ...report(t('pad.saved')), onSuccess: () => { setDraft(null); toast.success(t('pad.saved')) } })}
                >
                  {t('common.save')}
                </Button>
                {draft ? <Button variant="secondary" onClick={() => setDraft(null)}>{t('common.cancel')}</Button> : null}
              </div>
            </section>
          ) : null}
        </aside>
      </div>
    </QueryState>
  )
}
