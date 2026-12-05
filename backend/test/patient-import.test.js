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

test('Dentolize export columns: file numbers, titles, status and dates with times', () => {
  const { value, warnings } = normalizeImportRow(
    {
      firstName: 'نجلاء',
      lastName: 'ابراهيم محمد',
      phone: '+2_01204463193',
      dateOfBirth: '05/07/1994 00:00:00',
      gender: 'female',
      fileNumber: '#2847',
      nationality: 'EG',
      referralSource: 'Other',
      referralDetails: 'زميل',
      maritalStatus: 'متزوجة',
      title: 'د',
      inactive: 'true',
      emergencyName: 'محمد',
      emergencyLastName: 'ابراهيم',
      emergencyRelation: 'زوج',
    },
    '2026-12-05',
  )
  assert.deepEqual(warnings, [])
  assert.equal(value.phone, '01204463193')
  assert.equal(value.dateOfBirth, '1994-07-05')
  assert.equal(value.fileNumber, 2847)
  assert.equal(value.nationality, 'مصري')
  assert.equal(value.referralSource, 'other')
  assert.equal(value.maritalStatus, 'married')
  assert.equal(value.title, 'dr')
  assert.equal(value.status, 'inactive')
  assert.deepEqual(value.emergencyContact, { name: 'محمد ابراهيم', relationship: 'زوج', phone: '' })
  assert.equal(normalizeImportRow({ firstName: 'a', lastName: 'b', phone: '01000000000', inactive: 'false' }).value.status, 'active')
  assert.equal(normalizeImportRow({ firstName: 'a', lastName: 'b', phone: '01000000000', inactive: '1' }).value.status, 'inactive')
  assert.equal(normalizeImportRow({ firstName: 'a', lastName: 'b', phone: '01000000000', inactive: '0' }).value.status, 'active')
  // An unknown referral source is kept as text.
  const referral = normalizeImportRow({ firstName: 'a', lastName: 'b', phone: '01000000000', referralSource: 'Radio' }).value
  assert.equal(referral.referralSource, 'other')
  assert.equal(referral.referralDetails, 'Radio')
  assert.equal(normalizeImportRow({ firstName: 'a', lastName: 'b', phone: '01000000000', fileNumber: 'abc' }).warnings.includes('fileNumber'), true)
})
