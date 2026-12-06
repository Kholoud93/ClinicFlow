import assert from 'node:assert/strict'
import test from 'node:test'

// These run against their own database, so they never race the main API suite.
process.env.MONGODB_URI = (process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/clinicflow-test').replace(/\/([^/?]+)(\?|$)/, '/$1-ai$2')
delete process.env.ANTHROPIC_API_KEY

const { default: mongoose } = await import('mongoose')
const { createApp } = await import('../src/app.js')
const { connectDatabase } = await import('../src/config/database.js')
const { env } = await import('../src/config/env.js')
const { setAiClient } = await import('../src/modules/ai-assistant/ai-client.js')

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
  await mongoose.connection.dropDatabase()
  server = createApp().listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`
})

test.after(async () => {
  setAiClient(null)
  await mongoose.connection.dropDatabase()
  await new Promise((resolve) => server.close(resolve))
  await mongoose.disconnect()
})

const draft = {
  chiefComplaint: 'كحة وسخونية من 3 أيام',
  history: 'لا يوجد حساسية من أدوية',
  examination: 'Temp 38.5, chest clear',
  diagnosis: 'Acute pharyngitis',
  diagnosisCode: 'J02.9',
  plan: 'راحة وسوائل دافئة',
  medications: [{ drugName: 'Augmentin', strength: '1 g', dose: '1 tab', frequency: 'every 12 hours', duration: '7 days', instructions: 'after meals' }],
  followUp: 'بعد أسبوع',
  toCheck: [],
}

/** Stands in for the Claude client and records what it was sent. */
function fakeClient(behaviour) {
  const calls = []
  return {
    calls,
    beta: {
      messages: {
        parse: async (params) => {
          calls.push(params)
          return behaviour(params)
        },
      },
    },
  }
}

test('AI visit assistant drafts a note from dictation within the monthly cap', async () => {
  const register = await request('/auth/register', {
    method: 'POST',
    body: { fullName: 'AI Owner', email: 'ai-owner@example.com', phone: '+201000000600', password: 'password123' },
  })
  const owner = { token: register.json.data.token }
  owner.clinicId = (await request('/clinics', {
    method: 'POST',
    ...owner,
    body: { name: 'AI Clinic', slug: 'ai-clinic', type: 'general', phone: '+201000000601', email: 'ai@clinic.test', address: 'Street 60', city: 'Cairo', country: 'Egypt' },
  })).json.data.clinic.id
  await request('/staff', { method: 'POST', ...owner, body: { fullName: 'AI Desk', email: 'desk@ai.test', phone: '+201000000602', role: 'receptionist', status: 'active', password: 'password123' } })
  const desk = { token: (await request('/auth/login', { method: 'POST', body: { email: 'desk@ai.test', password: 'password123' } })).json.data.token, clinicId: owner.clinicId }
  const patientId = (await request('/patients', {
    method: 'POST',
    ...owner,
    body: { firstName: 'Salma', lastName: 'Secret', phone: '+201000000603', dateOfBirth: '1990-01-01', gender: 'female' },
  })).json.data.id
  const transcript = 'المريضة جاية بكحة وسخونية من تلت أيام، الحرارة 38.5، الصدر سليم، هنديها أوجمنتين 1 جرام كل 12 ساعة لمدة أسبوع'
  const ask = (who = owner, body = { transcript, patientId }) => request('/ai/visit-note', { method: 'POST', ...who, body })

  // Off until the owner switches it on.
  assert.equal((await ask()).status, 403)
  await request('/clinics/current', { method: 'PATCH', ...owner, body: { aiAssistant: true } })
  // No key on the server yet.
  let status = await request('/ai', owner)
  assert.equal(status.json.data.available, false)
  assert.equal(status.json.data.enabled, true)
  assert.equal((await ask()).status, 503)

  const client = fakeClient(() => ({ stop_reason: 'end_turn', parsed_output: draft, usage: { input_tokens: 900, output_tokens: 400 } }))
  setAiClient(client)
  // The front desk can't use it, and very short text is refused before any call.
  assert.equal((await ask(desk)).status, 403)
  assert.equal((await ask(owner, { transcript: 'كحة' })).status, 400)
  assert.equal(client.calls.length, 0)

  const ok = await ask()
  assert.equal(ok.status, 200)
  assert.deepEqual(ok.json.data.draft, draft)
  assert.equal(ok.json.data.usage.used, 1)
  // Only the dictation, age and sex go out: never the patient's name or phone.
  const sent = JSON.stringify(client.calls[0])
  assert.ok(sent.includes('أوجمنتين'))
  assert.ok(sent.includes('female'))
  assert.ok(!sent.includes('Salma') && !sent.includes('Secret') && !sent.includes('1000000603'))
  assert.equal(client.calls[0].model, 'claude-opus-5-5')

  // A refusal is reported, and a failed call doesn't use up a draft.
  setAiClient(fakeClient(() => ({ stop_reason: 'refusal', parsed_output: null, usage: {} })))
  assert.equal((await ask()).status, 422)
  setAiClient(fakeClient(() => {
    throw new Error('overloaded')
  }))
  assert.equal((await ask()).status, 502)
  status = await request('/ai', owner)
  assert.equal(status.json.data.used, 2)

  // The monthly cap.
  setAiClient(client)
  const limit = env.aiMonthlyLimit
  env.aiMonthlyLimit = 3
  try {
    assert.equal((await ask()).status, 200)
    assert.equal((await ask()).status, 429)
  } finally {
    env.aiMonthlyLimit = limit
  }

  const log = await request('/audit-logs?action=ai.visit-note', owner)
  assert.ok(log.json.data.length >= 2)
})
