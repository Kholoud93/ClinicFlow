export const fileCategories = ['lab', 'radiology', 'report', 'referral', 'other'] as const
export type FileCategory = (typeof fileCategories)[number]

export type PatientFile = {
  id: string
  patientId: string
  category: FileCategory
  title: string
  /** The date on the document (when the test or scan was done). */
  documentDate: string
  notes: string
  fileName: string
  contentType: string
  size: number
  addedByName: string
  createdAt: string
}

export type PatientFileUpload = {
  patientId: string
  category: FileCategory
  title: string
  documentDate: string
  notes: string
  fileName: string
  file: Blob
}
