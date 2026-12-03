import assert from 'node:assert/strict'
import test from 'node:test'
import {
  latinDigits,
  normalizeDate,
  normalizeGender,
  normalizeImportRow,
  normalizePhone,
} from '../src/modules/patients/patient-import.js'

const today = '2026-12-01'

test('Arabic-Indic digits become Latin digits', () => {
  assert.equal(latinDigits('٠١٠١٢٣٤٥٦٧٨'), '01012345678')
  assert.equal(latinDigits('۱۹۹۰'), '1990')
})

test('Egyptian mobiles are stored in one format', () => {
  assert.equal(normalizePhone('01012345678'), '01012345678')
  assert.equal(normalizePhone('+20 101 234 5678'), '01012345678')
  assert.equal(normalizePhone('00201012345678'), '01012345678')
  assert.equal(normalizePhone('1012345678'), '01012345678') // Excel dropped the zero
  assert.equal(normalizePhone('٠١٠١٢٣٤٥٦٧٨'), '01012345678')
  assert.equal(normalizePhone('+966 50 123 4567'), '+966501234567')
  assert.equal(normalizePhone('0223456789'), '0223456789')
  assert.equal(normalizePhone('123'), '')
  assert.equal(normalizePhone(''), '')
})

test('birth dates are read in the common formats, day first', () => {
  assert.equal(normalizeDate('1990-05-21', today), '1990-05-21')
  assert.equal(normalizeDate('1990/5/2', today), '1990-05-02')
  assert.equal(normalizeDate('21/05/1990', today), '1990-05-21')
  assert.equal(normalizeDate('2-5-1990', today), '1990-05-02')
  assert.equal(normalizeDate('21.5.1990', today), '1990-05-21')
  assert.equal(normalizeDate('1990-05-21T00:00:00.000Z', today), '1990-05-21')
  assert.equal(normalizeDate('٢١/٠٥/١٩٩٠', today), '1990-05-21')
  assert.equal(normalizeDate('33014', today), '1990-05-21') // Excel serial
  assert.equal(normalizeDate('31/02/1990', today), '')
  assert.equal(normalizeDate('2030-01-01', today), '')
  assert.equal(normalizeDate('1850-01-01', today), '')
  assert.equal(normalizeDate('unknown', today), '')
})

test('gender is read in English and Arabic', () => {
  for (const value of ['male', 'M', 'ذكر', 'ذ']) assert.equal(normalizeGender(value), 'male')
  for (const value of ['Female', 'f', 'أنثى', 'انثي', 'أ']) assert.equal(normalizeGender(value), 'female')
  assert.equal(normalizeGender(''), '')
  assert.equal(normalizeGender('?'), '')
})

test('a full name column is split into first and last name', () => {
  const { value, errors } = normalizeImportRow({ fullName: '  أحمد   محمد علي ', phone: '01012345678' }, today)
  assert.deepEqual(errors, [])
  assert.equal(value.firstName, 'أحمد')
  assert.equal(value.lastName, 'محمد علي')
})

test('a row without a name or phone is rejected; unreadable extras only warn', () => {
  assert.deepEqual(normalizeImportRow({ fullName: 'Ahmed', phone: '12' }, today).errors, ['name', 'phone'])

  const row = normalizeImportRow(
    { firstName: 'Sara', lastName: 'Ali', phone: '01012345678', email: 'not-an-email', dateOfBirth: 'soon', gender: 'x' },
    today,
  )
  assert.deepEqual(row.errors, [])
  assert.deepEqual(row.warnings, ['email', 'dateOfBirth', 'gender', 'incomplete'])
  assert.equal(row.value.email, '')
  assert.equal(row.value.dateOfBirth, '')
  assert.equal(row.value.gender, '')

  const complete = normalizeImportRow(
    { firstName: 'Sara', lastName: 'Ali', phone: '01012345678', dateOfBirth: '1/1/1990', gender: 'F', emergencyPhone: '1098765432' },
    today,
  )
  assert.deepEqual(complete.warnings, [])
  assert.equal(complete.value.emergencyContact.phone, '01098765432')
})
