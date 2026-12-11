import { z } from 'zod'

const text = (max) => z.string().trim().max(max)
const fields = {
  name: text(120).min(2),
  ingredient: text(160).optional(),
  strength: text(60).optional(),
  form: text(60).optional(),
  dose: text(120).optional(),
  frequency: text(120).optional(),
  duration: text(120).optional(),
  instructions: text(300).optional(),
  hidden: z.boolean().optional(),
}
const drugId = z.object({ drugId: z.string().regex(/^[0-9a-f]{24}$/i, 'Invalid drug') })

export const createDrugSchema = z.object({ body: z.object(fields) })
export const updateDrugSchema = z.object({ params: drugId, body: z.object(fields).partial() })
export const drugIdSchema = z.object({ params: drugId })
