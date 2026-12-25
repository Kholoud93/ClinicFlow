export const applicationStatuses = ['new', 'reviewed', 'contacted', 'rejected'] as const
export type ApplicationStatus = (typeof applicationStatuses)[number]

export type JobApplication = {
  id: string
  fullName: string
  phone: string
  email: string
  position: string
  message: string
  status: ApplicationStatus
  fileName: string
  contentType: string
  size: number
  createdAt: string
}

export type JobApplicationInput = {
  fullName: string
  phone: string
  email: string
  position: string
  message: string
  file: File
}
