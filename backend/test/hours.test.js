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
