import assert from 'node:assert/strict'
import test from 'node:test'

const { repeatDate } = await import('../src/modules/appointments/appointment.service.js')

test('a series repeats every week, two weeks, or a custom number of days, weeks or months', () => {
  const dates = (repeat, count = 3) => Array.from({ length: count }, (_, index) => repeatDate('2027-01-31', repeat, index))
  assert.deepEqual(dates({ every: 'week' }), ['2027-01-31', '2027-02-07', '2027-02-14'])
  assert.deepEqual(dates({ every: '2weeks' }), ['2027-01-31', '2027-02-14', '2027-02-28'])
  assert.deepEqual(dates({ every: 'custom', interval: 10, unit: 'day' }), ['2027-01-31', '2027-02-10', '2027-02-20'])
  assert.deepEqual(dates({ every: 'custom', interval: 3, unit: 'week' }), ['2027-01-31', '2027-02-21', '2027-03-14'])
  // A month keeps the day, or takes the month's last day when it is shorter.
  assert.deepEqual(dates({ every: 'custom', interval: 1, unit: 'month' }, 4), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'])
})
