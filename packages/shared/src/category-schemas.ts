import { z } from 'zod'

/** The group that cannot be renamed or deleted, listed last. */
export const OTHER_GROUP = 'other'
/** A group's ID: the three first ones are words, later ones are UUIDs. */
export const categoryGroupSchema = z.string().min(1).max(36)
export type CategoryGroup = z.infer<typeof categoryGroupSchema>
/** Who a category is offered to; null for both. It hides nothing and changes no split. */
export const usedBySchema = z.enum(['C', 'D']).nullable()
export type UsedBy = z.infer<typeof usedBySchema>

/** The icons a category can have; the web decides how each one looks. */
export const categoryIcons = [
  'house',
  'mower',
  'leaf',
  'wrench',
  'hammer',
  'paint',
  'sofa',
  'key',
  'drop',
  'zap',
  'flame',
  'wifi',
  'phone',
  'tv',
  'trash',
  'building',
  'landmark',
  'file',
  'briefcase',
  'receipt',
  'shield',
  'arba',
  'arca',
  'ezeiza',
  'monotributo',
  'plane',
  'car',
  'bus',
  'fuel',
  'bike',
  'heart',
  'pill',
  'cross',
  'cart',
  'utensils',
  'coffee',
  'shirt',
  'bag',
  'sparkle',
  'gift',
  'music',
  'paw',
  'book',
  'dumbbell',
  'wallet',
  'more',
] as const
export const categoryIconSchema = z.enum(categoryIcons)
export type CategoryIcon = z.infer<typeof categoryIconSchema>

const nameSchema = z.string().trim().min(1).max(60)

export const createCategoryGroupSchema = z
  .object({ id: z.string().uuid(), name: nameSchema })
  .strict()
export const updateCategoryGroupSchema = z.object({ name: nameSchema }).strict()
export const categoryGroupListSchema = z
  .object({
    id: categoryGroupSchema,
    name: z.string(),
    /** Has categories, also archived ones, so it cannot be deleted. */
    used: z.boolean(),
  })
  .array()
export type CategoryGroupEntry = z.infer<typeof categoryGroupListSchema>[number]

export const createCategorySchema = z
  .object({
    id: z.string().uuid(),
    name: nameSchema,
    group: categoryGroupSchema,
    icon: categoryIconSchema.optional(),
    turns: z.boolean().optional(),
    usedBy: usedBySchema.optional(),
  })
  .strict()

export const updateCategorySchema = z
  .object({
    name: nameSchema.optional(),
    group: categoryGroupSchema.optional(),
    icon: categoryIconSchema.optional(),
    turns: z.boolean().optional(),
    usedBy: usedBySchema.optional(),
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
  /** Paid by the month's turn. */
  turns: z.boolean(),
  usedBy: usedBySchema,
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
