import assert from 'node:assert/strict'
import test from 'node:test'

// Its own database and server (with its own rate limit), so it never races the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-push$2')

const { default: mongoose } = await import('mongoose')
const { freshDatabase } = await import('./helpers/fresh-database.js')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')
const { PushSubscription } = await import('../src/modules/push/push.model.js')
const { pushReceiver } = await import('./helpers/push-receiver.js')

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

const until = async (check) => {
  for (let i = 0; i < 50 && !(await check()); i += 1) await new Promise((resolve) => setTimeout(resolve, 40))
}

test('visit notices reach members\' devices through the browser push service', async () => {
  const register = await request('/auth/register', { method: 'POST', body: { fullName: 'Push Owner', email: 'owner@push.test', phone: '+201000000800', password: 'password123' } })
  const owner = { token: register.json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'Push Clinic', slug: 'push-clinic', type: 'general', phone: '+201000000801', email: 'clinic@push.test', address: 'Street 1', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  const addStaff = async (role, email, phone) => {
    assert.equal((await request('/staff', { method: 'POST', ...owner, body: { fullName: `Push ${role}`, email, phone, role, status: 'active', password: 'password123' } })).status, 201)
    const login = await request('/auth/login', { method: 'POST', body: { email, password: 'password123' } })
    return { token: login.json.data.token, clinicId: owner.clinicId }
  }
  const desk = await addStaff('receptionist', 'desk@push.test', '+201000000802')
  const doctor = await addStaff('doctor', 'doctor@push.test', '+201000000803')
  const specialtyId = (await request('/specialties', { method: 'POST', ...owner, body: { name: 'Internal medicine', department: 'general' } })).json.data.id
  const serviceId = (await request('/services', { method: 'POST', ...owner, body: { specialtyId, name: 'Check-up', durationMinutes: 20, price: 400 } })).json.data.id
  const doctorId = (await request('/doctors', {
    method: 'POST',
    ...owner,
    body: {
      firstName: 'Mona', lastName: 'Sherif', specialtyId, email: 'doctor@push.test', phone: '+201000000804', serviceIds: [serviceId],
      workingHours: Array.from({ length: 7 }, (_, day) => ({ day, enabled: true, start: '00:00', end: '23:59' })),
    },
  })).json.data.id
  const patientId = (await request('/patients', { method: 'POST', ...owner, body: { firstName: 'Karim', lastName: 'Fawzy', phone: '+201000000805', dateOfBirth: '1990-01-01', gender: 'male' } })).json.data.id
  const appointment = (await request('/appointments', {
    method: 'POST',
    ...desk,
    body: { patientId, doctorId, specialtyId, serviceId, date: '2027-05-03', startTime: '11:00', status: 'confirmed' },
  })).json.data
  const setStatus = (who, status) => request(`/appointments/${appointment.id}/status`, { method: 'PATCH', ...who, body: { status } })

  // Devices agree to notices; only a browser's push service is accepted as the address.
  const push = await pushReceiver()
  assert.ok((await request('/push/key', doctor)).json.data.publicKey)
  assert.equal((await request('/push/subscriptions', { method: 'POST', ...doctor, body: { ...push.device('doctor'), language: 'ar' } })).status, 200)
  assert.equal((await request('/push/subscriptions', { method: 'POST', ...desk, body: { ...push.device('desk'), language: 'en' } })).status, 200)
  assert.equal((await request('/push/subscriptions', { method: 'POST', ...desk, body: { ...push.device('x'), endpoint: 'https://example.com/hook' } })).status, 400)
  assert.equal((await request('/push/subscriptions', { method: 'POST', body: push.device('y') })).status, 401)

  // Check-in: the clinician's phone gets it, encrypted and signed, with the patient's name.
  assert.equal((await setStatus(desk, 'arrived')).status, 200)
  const [arrived] = await push.waitFor(1)
  assert.equal(arrived.name, 'doctor')
  assert.equal(arrived.headers['content-encoding'], 'aes128gcm')
  assert.match(arrived.headers.authorization, /^vapid /)
  assert.deepEqual(arrived.payload, { title: 'وصل مريض', body: 'Karim Fawzy وصل ومستني دخول الجلسة.', url: `/app/appointments/${appointment.id}`, tag: `patient-arrived:${appointment.id}` })

  // Session started: the front desk's device, in its own language.
  assert.equal((await setStatus(doctor, 'in-session')).status, 200)
  const started = (await push.waitFor(2))[1]
  assert.equal(started.name, 'desk')
  assert.equal(started.payload.title, 'Session started')
  assert.equal(started.payload.body, 'Karim Fawzy went in with Mona Sherif.')

  // The front desk's phone was uninstalled: the push service says so and the device is forgotten.
  push.uninstall('desk')
  assert.equal((await setStatus(doctor, 'completed')).status, 200)
  await until(async () => !(await PushSubscription.exists({ endpoint: /\/push\/desk$/ })))
  assert.equal(await PushSubscription.countDocuments({ endpoint: /\/push\/desk$/ }), 0)

  // Turning notices off removes only that member's own device.
  const doctorDevice = (await PushSubscription.findOne({ endpoint: /\/push\/doctor$/ })).endpoint
  await request('/push/subscriptions', { method: 'DELETE', ...desk, body: { endpoint: doctorDevice } })
  assert.equal(await PushSubscription.countDocuments({ endpoint: doctorDevice }), 1)
  assert.equal((await request('/push/subscriptions', { method: 'DELETE', ...doctor, body: { endpoint: doctorDevice } })).status, 200)
  assert.equal(await PushSubscription.countDocuments({ endpoint: doctorDevice }), 0)
  await push.close()
})
