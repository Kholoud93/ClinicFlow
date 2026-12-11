import { readFileSync } from 'node:fs'
import { CLINIC_TYPE } from '../../constants/clinic-types.js'
import { ApiError } from '../../utils/api-error.js'
import { Clinic } from '../clinics/clinic.model.js'
import { Drug } from './drug.model.js'

/** The psychiatry list every mental-health clinic starts with: [name, ingredient, strength, form]. */
const PSYCHIATRY_DRUGS = JSON.parse(readFileSync(new URL('./psychiatry-drugs.json', import.meta.url), 'utf8'))

const DUPLICATE = 'This drug is already on the list'

/** A mental-health clinic gets the psychiatry list once; after that the list is the clinic's own. */
async function seedOnce(clinic) {
  if (clinic.type !== CLINIC_TYPE.MENTAL_HEALTH) return
  const claimed = await Clinic.findOneAndUpdate({ _id: clinic._id, drugListSeeded: { $ne: true } }, { $set: { drugListSeeded: true } })
  if (!claimed) return
  const docs = PSYCHIATRY_DRUGS.map(([name, ingredient, strength, form]) => ({ clinicId: clinic._id, name, ingredient, strength, form }))
  await Drug.insertMany(docs, { ordered: false }).catch((error) => {
    if (error.code !== 11000 && !error.writeErrors) throw error
  })
}

export async function listDrugs(clinic) {
  await seedOnce(clinic)
  const drugs = await Drug.find({ clinicId: clinic._id }).sort({ uses: -1, name: 1, strength: 1 })
  return drugs.map((drug) => drug.toSafeObject())
}

async function findDrug(clinicId, drugId) {
  const drug = await Drug.findOne({ _id: drugId, clinicId })
  if (!drug) throw new ApiError(404, 'Drug not found')
  return drug
}

function duplicate(error) {
  if (error?.code === 11000) throw new ApiError(409, DUPLICATE, [{ path: 'name', message: DUPLICATE }])
  throw error
}

export async function createDrug(clinic, input) {
  await seedOnce(clinic)
  const drug = await Drug.create({ ...input, clinicId: clinic._id }).catch(duplicate)
  return drug.toSafeObject()
}

export async function updateDrug(clinicId, drugId, input) {
  const drug = await findDrug(clinicId, drugId)
  Object.assign(drug, input)
  await drug.save().catch(duplicate)
  return drug.toSafeObject()
}

export async function deleteDrug(clinicId, drugId) {
  const drug = await findDrug(clinicId, drugId)
  await drug.deleteOne()
}

/** Counts each drug on a new prescription, so the clinic's usual drugs are suggested first. */
export async function countUses(clinicId, items) {
  await Promise.all(items.map((item) => Drug.updateMany({ clinicId, name: item.drugName, strength: item.strength ?? '' }, { $inc: { uses: 1 } })))
}
