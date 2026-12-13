import type { ExamSection } from '../../types/examination.types.ts'

/**
 * The psychiatric examination sheet, in the order it is taken. Headings stay in
 * English (as psychiatrists write them, and as in the clinic's old system), so
 * imported examinations line up with new ones. A section is free text, labelled
 * answers, or both.
 */
export const EXAM_TEMPLATE: { title: string; fields?: string[] }[] = [
  { title: 'Complaint - Informant' },
  { title: 'Complaint - Patient' },
  { title: 'المتابعات السابقة' },
  { title: 'HPI' },
  { title: 'Past history - Previous episodes', fields: ['Dates', 'Symptoms', 'Treatment', 'Suicidal attempts'] },
  { title: 'Family history', fields: ['Father', 'Mother', 'Consanguinity', 'Family history of medical illness', 'Family history of psychiatric illness and substance abuse'] },
  { title: 'Personal History', fields: ['Prenatal, natal and postnatal', 'Developmental history', 'Neurotic traits', 'Educational record', 'Work record', 'Military service', 'Psychosexual history', 'Current living situation'] },
  { title: 'Marital history', fields: ['Name of spouse', 'Age', 'Education', 'Occupation', 'Relation to spouse', 'Children', 'Relation with children'] },
  { title: 'Risk Assessment', fields: ['Self', 'To others', 'From others'] },
  { title: 'Legal History' },
  { title: 'Premorbid personality', fields: ['Extrovert or introvert', 'React to stress', 'Impulsivity', 'Religiosity', 'Traits'] },
  { title: 'Medical history', fields: ['Hypertension', 'DM', 'Hypothyroidism', 'Hyperthyroidism', 'Liver problem', 'Kidney problem', 'SLE', 'Brain tumours', 'Cardiovascular disease', 'Crohn’s disease', 'Epilepsy', 'Erectile dysfunction (impotence)', 'Fibromyalgia', 'HIV', 'Iron deficiency anaemia', 'Others'] },
  { title: 'Addiction history', fields: ['Dates', 'Type of substance', 'Mode', 'Amount', 'Consequences'] },
  { title: 'MSE', fields: ['Appearance', 'Behavior', 'Speech', 'Mood & Affect', 'Thought (Form & Content)', 'Perception', 'Cognition', 'Intelligence', 'Abstraction', 'Judgement', 'Insight'] },
  { title: 'Differential diagnosis' },
  { title: 'Formulation' },
  { title: 'Management plan', fields: ['Investigations', 'Diagnosis', 'Pharmacological TTT', 'Psychotherapy', 'Hospitalization'] },
]

const key = (value: string) => value.toLowerCase().replace(/[^a-z؀-ۿ]/g, '')

/**
 * The sheet to fill: every template section, with what an existing examination
 * already holds placed under it, and any extra section it has kept at the end.
 */
export function sheetFor(sections: ExamSection[] = []): ExamSection[] {
  const byTitle = new Map(sections.map((section) => [key(section.title), section]))
  const sheet = EXAM_TEMPLATE.map(({ title, fields = [] }) => {
    const found = byTitle.get(key(title))
    byTitle.delete(key(title))
    const values = new Map((found?.fields ?? []).map((field) => [key(field.label), field.value]))
    const known = fields.map((label) => {
      const value = values.get(key(label)) ?? ''
      values.delete(key(label))
      return { label, value }
    })
    const extra = (found?.fields ?? []).filter((field) => values.has(key(field.label)))
    return { title, text: found?.text ?? '', fields: [...known, ...extra] }
  })
  return [...sheet, ...byTitle.values()]
}
