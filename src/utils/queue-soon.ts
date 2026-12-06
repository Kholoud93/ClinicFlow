/**
 * When to tell a patient their turn is close: at the clinic, with one patient
 * left or ten minutes (a therapy patient who came early waits for their time); not here yet, a quarter of an hour ahead so they can set off.
 */
export function turnIsSoon(queue: { ahead: number; waitMinutes: number; booked?: boolean } | null | undefined) {
  if (!queue) return false
  if (queue.booked) return queue.waitMinutes <= 15
  return queue.ahead === 1 || (queue.waitMinutes > 0 && queue.waitMinutes <= 10)
}
