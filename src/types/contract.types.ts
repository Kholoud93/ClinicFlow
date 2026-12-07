export const contractKinds = ['insurance', 'company', 'syndicate', 'other'] as const
export type ContractKind = (typeof contractKinds)[number]

export const claimStatuses = ['pending', 'submitted', 'paid', 'rejected'] as const
export type ClaimStatus = (typeof claimStatuses)[number]

/** Why a contract doesn't cover a visit (backend contract.service.js). */
export type CoverageProblem = 'inactive' | 'notStarted' | 'expired' | 'doctor' | 'service' | 'surgery'

/** An insurer, company or syndicate the clinic bills for its patients. */
export type Contract = {
  id: string
  name: string
  kind: ContractKind
  contactName: string
  phone: string
  email: string
  /** What part of each bill the contract pays. */
  coveragePercent: number
  /** The most it pays for one visit; 0 = no cap. */
  maxPerVisit: number
  /** Doctors who accept it; empty = every doctor. */
  doctorIds: string[]
  /** Services it covers; empty = every service. */
  serviceIds: string[]
  /** Doctors whose operations it covers; empty = no operations. */
  surgeryDoctorIds: string[]
  requiresApproval: boolean
  validFrom: string
  validTo: string
  notes: string
  active: boolean
}

export type ContractFormValues = Omit<Contract, 'id'>

export type Coverage = {
  covered: boolean
  problem: CoverageProblem | null
  coveragePercent: number
  maxPerVisit: number
  requiresApproval: boolean
  contractShare: number
  price: number
}

export type Claim = {
  invoiceId: string
  number: string
  issuedOn: string
  contractId: string
  contractName: string
  patientId: string
  patientName: string
  fileNumber: number | null
  memberNumber: string
  doctorName: string
  serviceName: string
  surgery: boolean
  visitDate: string
  approvalNumber: string
  total: number
  contractShare: number
  patientShare: number
  claim: { status: ClaimStatus; submittedOn: string; settledOn: string; rejectedAmount: number; note: string }
}

export type ClaimTotals = { claimed: number } & Record<ClaimStatus, number>

export type ClaimFilters = { contractId?: string; status?: ClaimStatus; from?: string; to?: string }
