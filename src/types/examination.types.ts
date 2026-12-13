export type ExamField = { label: string; value: string }

export type ExamSection = { title: string; text: string; fields: ExamField[] }

export type Examination = {
  id: string
  patientId: string
  doctorId: string | null
  authorName: string
  date: string
  sections: ExamSection[]
  imported: boolean
  writtenAt: string
  createdAt: string
  updatedAt: string
}

export type ExaminationInput = { date: string; sections: ExamSection[] }

/** An examination from another system, before it is matched to a patient. */
export type ExamImportRow = {
  line: number
  sourceId?: string
  phone?: string
  patientName?: string
  date?: string
  author?: string
  sections: ExamSection[]
}
