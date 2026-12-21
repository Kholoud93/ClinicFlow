import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database and server, so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-careteam$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')

let server
let baseUrl

async function request(path, { method = 'GET', token, clinicId, body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (clinicId) headers['X-Clinic-Id'] = clinicId
  const response = await fetch(`${baseUrl}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined })
  return { status: response.status, json: await response.json() }
}

test.before(async () => {
  await connectDatabase(env.mongodbUri)
  await freshDatabase()
  server = createApp().listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`
})

test.after(async () => {
  await mongoose.connection.dropDatabase()
  await new Promise((resolve) => server.close(resolve))
  await mongoose.disconnect()
})

test('care team: the following doctor and specialist see each other on the patient file', async () => {
  const register = await request('/auth/register', { method: 'POST', body: { fullName: 'Dr Owner', email: 'owner@team.test', phone: '+201000000980', password: 'password123' } })
  const owner = { token: register.json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Team Clinic', slug: 'team-clinic', type: 'mental-health', phone: '+201000000981', email: 'clinic@team.test', address: 'Street 1', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const addSpecialty = async (name, department) => (await request('/specialties', { method: 'POST', ...owner, body: { name, department } })).json.data.id
  const psychiatryId = await addSpecialty('Adult Psychiatry', 'psychiatry')
  const therapyId = await addSpecialty('Individual Therapy', 'therapy')
  async function addClinician(fullName, email, phone, role, specialtyId) {
    assert.equal((await request('/staff', { method: 'POST', ...owner, body: { fullName, email, phone, role, status: 'active', password: 'password123' } })).status, 201)
    const [firstName, lastName] = fullName.split(' ')
    const id = (await request('/doctors', { method: 'POST', ...owner, body: { firstName, lastName, specialtyId, email, phone, serviceIds: [] } })).json.data.id
    const login = await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })
    return { id, token: login.json.data.token, clinicId: owner.clinicId }
  }
  const doctor = await addClinician('Ahmed Samir', 'ahmed@team.test', '+201000000982', 'psychiatrist', psychiatryId)
  const therapist = await addClinician('Mariam Adel', 'mariam@team.test', '+201000000983', 'therapist', therapyId)
  const outsider = await addClinician('Hany Fathy', 'hany@team.test', '+201000000984', 'therapist', therapyId)

  const created = await request('/patients', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Case', lastName: 'Test', phone: '+201000000985', dateOfBirth: '1990-01-01', gender: 'female', primaryDoctorId: doctor.id, primaryTherapistId: therapist.id },
  })
  assert.equal(created.status, 201)
  const patientId = created.json.data.id
  assert.equal(created.json.data.primaryTherapistId, therapist.id)

  // Each clinician on the case opens the file and sees the other; one off the case can't.
  const asDoctor = await request(`/patients/${patientId}`, doctor)
  assert.equal(asDoctor.status, 200)
  assert.equal(asDoctor.json.data.primaryTherapistId, therapist.id)
  const asTherapist = await request(`/patients/${patientId}`, therapist)
  assert.equal(asTherapist.status, 200)
  assert.equal(asTherapist.json.data.primaryDoctorId, doctor.id)
  assert.notEqual((await request(`/patients/${patientId}`, outsider)).status, 200)

  // Changed or cleared from the file; a clinician from elsewhere is refused.
  assert.equal((await request(`/patients/${patientId}`, { method: 'PATCH', ...owner, body: { primaryTherapistId: '0123456789abcdef01234567' } })).status, 400)
  const moved = await request(`/patients/${patientId}`, { method: 'PATCH', ...owner, body: { primaryTherapistId: outsider.id } })
  assert.equal(moved.json.data.primaryTherapistId, outsider.id)
  assert.equal((await request(`/patients/${patientId}`, outsider)).status, 200)
  const cleared = await request(`/patients/${patientId}`, { method: 'PATCH', ...owner, body: { primaryTherapistId: null } })
  assert.equal(cleared.json.data.primaryTherapistId, null)

  // An online booking under a clinician doesn't open the file until the clinic confirms it.
  const { Appointment } = await import('../src/modules/appointments/appointment.model.js')
  assert.equal((await request(`/patients/${patientId}`, outsider)).status, 404)
  const online = await Appointment.create({
    clinicId: owner.clinicId,
    patientId,
    doctorId: outsider.id,
    specialtyId: therapyId,
    serviceId: new mongoose.Types.ObjectId(),
    department: 'therapy',
    date: '2026-12-20',
    startTime: '10:00',
    endTime: '10:50',
    startAt: new Date('2026-12-20T08:00:00.000Z'),
    endAt: new Date('2026-12-20T08:50:00.000Z'),
    status: 'pending',
    source: 'online',
    bookingReference: 'TEAM-0001',
  })
  assert.equal((await request(`/patients/${patientId}`, outsider)).status, 404)
  await Appointment.updateOne({ _id: online._id }, { $set: { status: 'confirmed' } })
  assert.equal((await request(`/patients/${patientId}`, outsider)).status, 200)
})
