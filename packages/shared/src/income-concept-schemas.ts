import { z } from 'zod'
import { categoryIconSchema } from './category-schemas'

const nameSchema = z.string().trim().min(1).max(60)

export const createIncomeConceptSchema = z
  .object({
    id: z.string().uuid(),
    name: nameSchema,
    icon: categoryIconSchema.optional(),
  })
  .strict()

export const updateIncomeConceptSchema = z
  .object({
    name: nameSchema.optional(),
    icon: categoryIconSchema.optional(),
    archived: z.literal(true).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'Nothing to change')

export const incomeConceptSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  icon: z.string(),
  archived: z.boolean(),
  /** Has movements, so it can only be archived. */
  used: z.boolean(),
  accounts: z.object({ ARS: z.string().uuid(), USD: z.string().uuid() }),
})
export const incomeConceptListSchema = incomeConceptSchema.array()

export type IncomeConcept = z.infer<typeof incomeConceptSchema>
export type CreateIncomeConceptRequest = z.infer<typeof createIncomeConceptSchema>
export type UpdateIncomeConceptRequest = z.infer<typeof updateIncomeConceptSchema>
