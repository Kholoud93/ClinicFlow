import type { VisitType } from '../types/appointment.types.ts'

/** The day board card's edge, in the same colour as the chip. */
export const VISIT_TYPE_EDGE: Record<VisitType, string> = {
  first: 'border-s-[6px] border-amber-300',
  'follow-up': 'border-s-[6px] border-sky-200',
  session: 'border-s-[6px] border-fuchsia-200',
  test: 'border-s-[6px] border-lime-200',
}
