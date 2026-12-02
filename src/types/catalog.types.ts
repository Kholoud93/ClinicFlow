export type Specialty = {
  id: string
  clinicId: string
  nameKey: string
  name: string
  descriptionKey: string
  description: string
  active: boolean
}

export type SpecialtyFormValues = {
  name: string
  description: string
  active: boolean
}

export type ClinicService = {
  id: string
  clinicId: string
  specialtyId: string
  nameKey: string
  name: string
  durationMinutes: number
  price: number
  active: boolean
}

export type ServiceFormValues = {
  specialtyId: string
  name: string
  durationMinutes: number
  price: number
  active: boolean
}
