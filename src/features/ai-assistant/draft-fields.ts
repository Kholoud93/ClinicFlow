import type { VisitNoteDraft } from '../../types/ai-assistant.types.ts'

export type DraftFields = { reason: string; notes: string; diagnosis: string; diagnosisCode: string; treatment: string }

/** Turns the draft into the general note's fields. */
export function draftToFields(draft: VisitNoteDraft, labels: { history: string; exam: string; medicines: string; followUp: string }): DraftFields {
  const medicines = draft.medications.map((item) =>
    [item.drugName, item.strength, item.dose, item.frequency, item.duration, item.instructions].filter(Boolean).join(' – '),
  )
  return {
    reason: draft.chiefComplaint,
    notes: [draft.history && `${labels.history}: ${draft.history}`, draft.examination && `${labels.exam}: ${draft.examination}`].filter(Boolean).join('\n'),
    diagnosis: draft.diagnosis,
    diagnosisCode: draft.diagnosisCode,
    treatment: [
      draft.plan,
      medicines.length ? `${labels.medicines}:\n${medicines.map((line) => `- ${line}`).join('\n')}` : '',
      draft.followUp && `${labels.followUp}: ${draft.followUp}`,
    ].filter(Boolean).join('\n'),
  }
}
