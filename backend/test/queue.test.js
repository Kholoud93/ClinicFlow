import assert from 'node:assert/strict'
import test from 'node:test'
import { buildQueues } from '../src/modules/queue/queue.service.js'

const now = new Date('2027-03-10T10:00:00Z')
const at = (minutes) => new Date(now.getTime() + minutes * 60_000)
const visit = (id, status, start, length = 20, extra = {}) => ({
  _id: id, doctorId: 'doc', status, startAt: at(start), endAt: at(start + length), ...extra,
})

test('patients booked for soon get a turn after everyone at the clinic', () => {
  const { positions, byDoctor } = buildQueues([
    visit('inside', 'in-session', -10, 20, { startedAt: at(-10) }),
    visit('waiting', 'arrived', 0, 20, { arrivedAt: at(-5) }),
    visit('soon', 'confirmed', 15),
    visit('later', 'pending', 90),
    visit('tooLate', 'confirmed', -45),
    visit('farOff', 'confirmed', 180),
  ], now)

  // At the clinic: unchanged.
  assert.deepEqual(positions.get('waiting'), { ahead: 1, waitMinutes: 10 })
  // Not here yet: behind the one inside and the one waiting, and never sooner than their own time.
  assert.deepEqual(positions.get('soon'), { ahead: 2, waitMinutes: 30, booked: true })
  assert.deepEqual(positions.get('later'), { ahead: 3, waitMinutes: 90, booked: true })
  // Long past their time, or hours away: no place in line.
  assert.equal(positions.has('tooLate'), false)
  assert.equal(positions.has('farOff'), false)
  // The waiting-room screen still lists only patients at the clinic.
  assert.deepEqual(byDoctor.get('doc').waiting.map((item) => item._id), ['waiting'])
})

test('therapy patients who come early wait for their booked time; others go in by arrival', () => {
  const { positions } = buildQueues([
    visit('therapy', 'arrived', 30, 50, { arrivedAt: at(-1), department: 'therapy', doctorId: 'therapist' }),
    visit('psychiatry', 'arrived', 30, 20, { arrivedAt: at(-1), department: 'psychiatry' }),
  ], now)
  assert.deepEqual(positions.get('therapy'), { ahead: 0, waitMinutes: 30 })
  assert.deepEqual(positions.get('psychiatry'), { ahead: 0, waitMinutes: 0 })
})

test('booked times are read in the clinic\'s own clock, not UTC', () => {
  // 10:00Z is 12:00 in Cairo (winter). A visit booked for 12:00 Cairo time is stored as 12:00Z.
  const real = new Date('2027-01-10T10:00:00Z')
  const due = { _id: 'due', doctorId: 'doc', status: 'confirmed', startAt: new Date('2027-01-10T12:15:00Z'), endAt: new Date('2027-01-10T12:35:00Z') }
  const { positions } = buildQueues([due], real, 'Africa/Cairo')
  // Fifteen minutes away at the clinic, not two hours and a quarter.
  assert.deepEqual(positions.get('due'), { ahead: 0, waitMinutes: 15, booked: true })
})
