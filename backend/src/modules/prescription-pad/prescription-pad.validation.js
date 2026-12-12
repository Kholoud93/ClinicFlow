import { z } from 'zod'

const percent = z.number().min(0).max(100)
const point = z.object({ x: percent, y: percent })

export const imageSchema = z.object({ body: z.object({ image: z.string().min(1) }) })

export const layoutSchema = z.object({
  body: z.object({
    layout: z.object({
      name: point,
      date: point,
      diagnosis: point,
      notes: point,
      body: z.object({ x: percent, y: percent, w: z.number().min(10).max(100), h: z.number().min(10).max(100) }),
      signature: z.object({ x: percent, y: percent, w: z.number().min(5).max(100) }),
    }),
  }),
})

export const doctorImageSchema = z.object({ params: z.object({ doctorId: z.string().min(1) }) })
