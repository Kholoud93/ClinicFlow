import assert from 'node:assert/strict'
import test from 'node:test'
import { buildSlots, isWithinWorkingHours, toMinutes } from '../src/utils/hours.js'

const hours = [
  { day: 0, enabled: false, start: '09:00', end: '17:00' },
  { day: 1, enabled: true, start: '09:00', end: '17:00' },
  { day: 2, enabled: true, start: '09:00', end: '17:00' },
  { day: 3, enabled: true, start: '09:00', end: '17:00' },
  { day: 4, enabled: true, start: '09:00', end: '17:00' },
  { day: 5, enabled: false, start: '09:00', end: '17:00' },
  { day: 6, enabled: false, start: '09:00', end: '17:00' },
]

test('toMinutes converts clock times', () => {
  assert.equal(toMinutes('09:30'), 570)
})

test('isWithinWorkingHours accepts valid Monday slot', () => {
  assert.equal(isWithinWorkingHours(hours, '2026-11-23', '10:00', '10:30'), true)
})

test('isWithinWorkingHours rejects Friday', () => {
  assert.equal(isWithinWorkingHours(hours, '2026-11-20', '10:00', '10:30'), false)
})

test('buildSlots marks overlapping ranges unavailable', () => {
  const slots = buildSlots(hours, '2026-11-23', 30, [{ start: '10:00', end: '10:30' }])
  const ten = slots.find((slot) => slot.time === '10:00')
  const nineThirty = slots.find((slot) => slot.time === '09:30')
  assert.equal(ten.available, false)
  assert.equal(nineThirty.available, true)
})

test('a day that ends at 00:00 runs until midnight', () => {
  const late = hours.map((item) => ({ ...item, start: '10:00', end: '00:00' }))
  // 2026-12-14 is a Monday.
  assert.equal(isWithinWorkingHours(late, '2026-12-14', '23:00', '24:00'), true)
  assert.equal(isWithinWorkingHours(late, '2026-12-14', '09:30', '10:30'), false)
  const slots = buildSlots(late, '2026-12-14', 60, [])
  assert.equal(slots.length, 14)
  assert.equal(slots[0].time, '10:00')
  assert.equal(slots.at(-1).end, '24:00')
})
