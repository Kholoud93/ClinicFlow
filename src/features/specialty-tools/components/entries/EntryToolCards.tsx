import { useSpecialtyTool } from '../../../../hooks/use-specialty-tools.ts'
import { BodyMapCard } from './BodyMapCard.tsx'
import { EyeCard } from './EyeCard.tsx'
import { GynCard } from './GynCard.tsx'
import { LaserCard } from './LaserCard.tsx'
import { PhysioCard } from './PhysioCard.tsx'
import { PregnancyCard } from './PregnancyCard.tsx'
import { SurgeryCard } from './SurgeryCard.tsx'
import { VitalsCard } from './VitalsCard.tsx'

/** The specialty tools the clinic switched on, on one patient's file. */
export function EntryToolCards({ patientId, patientName }: { patientId: string; patientName: string }) {
  const vitals = useSpecialtyTool('vitals')
  const pregnancy = useSpecialtyTool('pregnancy')
  const surgery = useSpecialtyTool('surgery')
  const body = useSpecialtyTool('body')
  const eye = useSpecialtyTool('eye')
  const laser = useSpecialtyTool('laser')
  const physio = useSpecialtyTool('physio')
  return (
    <>
      {vitals ? <VitalsCard patientId={patientId} /> : null}
      {pregnancy ? <PregnancyCard patientId={patientId} /> : null}
      {pregnancy ? <GynCard patientId={patientId} /> : null}
      {surgery ? <SurgeryCard patientId={patientId} /> : null}
      {body ? <BodyMapCard patientId={patientId} /> : null}
      {eye ? <EyeCard patientId={patientId} patientName={patientName} /> : null}
      {laser ? <LaserCard patientId={patientId} /> : null}
      {physio ? <PhysioCard patientId={patientId} /> : null}
    </>
  )
}
