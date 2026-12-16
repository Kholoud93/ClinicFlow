import assert from 'node:assert/strict'
import test from 'node:test'
import { names } from '../src/modules/doctors/doctor-import.js'
import { looseNameRegExp } from '../src/utils/regexp.js'

test('a name search finds the other common Arabic spellings', () => {
  assert.ok(looseNameRegExp('احمد').test('أحمد'))
  assert.ok(looseNameRegExp('هبه').test('هبة'))
  assert.ok(looseNameRegExp('اسلام').test('إسلام'))
  assert.ok(looseNameRegExp('مسئول').test('مسؤول'))
  assert.ok(looseNameRegExp('اية').test('آية'))
  assert.ok(looseNameRegExp('على').test('علي'))
  assert.ok(looseNameRegExp('أحمد').test('أَحْمَد'))
  assert.ok(!looseNameRegExp('محمد').test('احمد'))
  assert.ok(!looseNameRegExp('a.b').test('axb'))
  assert.ok(looseNameRegExp('(x').test('(x'))
})

test('a clinician title is dropped only when it is a whole word', () => {
  assert.equal(names({ fullName: 'Dr. Ahmed Ali' }).firstName, 'Ahmed')
  assert.equal(names({ fullName: 'د/ محمد حمزة' }).firstName, 'محمد')
  assert.equal(names({ fullName: 'دكتورة هبة سامي' }).firstName, 'هبة')
  assert.equal(names({ fullName: 'Drew Adams' }).firstName, 'Drew')
  assert.equal(names({ firstName: 'Doctorow', lastName: 'Cory' }).firstName, 'Doctorow')
})
