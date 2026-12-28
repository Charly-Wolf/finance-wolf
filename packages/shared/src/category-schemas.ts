import { z } from 'zod'

export const categoryGroups = ['sierra', 'ezeiza', 'other'] as const
export const categoryGroupSchema = z.enum(categoryGroups)
export type CategoryGroup = z.infer<typeof categoryGroupSchema>

const nameSchema = z.string().trim().min(1).max(60)

export const createCategorySchema = z
  .object({ id: z.string().uuid(), name: nameSchema, group: categoryGroupSchema })
  .strict()

export const updateCategorySchema = z
  .object({
    name: nameSchema.optional(),
    group: categoryGroupSchema.optional(),
    archived: z.literal(true).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'Nothing to change')

export const categorySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  group: categoryGroupSchema,
  icon: z.string(),
  archived: z.boolean(),
  /** Has movements, so it can only be archived. */
  used: z.boolean(),
  /** A bill books its payments here, so it cannot be archived or deleted. */
  billed: z.boolean(),
  accounts: z.object({ ARS: z.string().uuid(), USD: z.string().uuid() }),
})
export const categoryListSchema = categorySchema.array()

export type Category = z.infer<typeof categorySchema>
export type CreateCategoryRequest = z.infer<typeof createCategorySchema>
export type UpdateCategoryRequest = z.infer<typeof updateCategorySchema>
