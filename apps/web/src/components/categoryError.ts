import { RequestError } from '../lib/api'

/** The message key for a refused change to a category or an income concept. */
export function categoryErrorKey(cause: unknown, income: boolean): string {
  const code = cause instanceof RequestError ? cause.code : undefined
  if (income && code === 'duplicate_name') return 'categories.errors.duplicate_concept'
  if (income && code !== 'concept_in_use') return 'categories.errors.unknown_concept'
  const known = [
    'duplicate_name',
    'category_billed',
    'category_in_use',
    'concept_in_use',
    'group_in_use',
  ]
  return `categories.errors.${code && known.includes(code) ? code : 'unknown'}`
}
