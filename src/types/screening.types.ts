/** A short test from the clinic's site, sent with a booking. */
export type SiteScreeningInput = {
  test: string
  instrument: string
  title: string
  score: number
  max: number
  band: string
  level: number
  answers: number[]
  items: Array<{ question: string; answer: string }>
}

/** A site test kept on a patient's file. */
export type SiteScreening = Omit<SiteScreeningInput, 'answers'> & {
  id: string
  patientId: string
  appointmentId: string | null
  flagged: boolean
  takenOn: string
  createdAt: string
}
