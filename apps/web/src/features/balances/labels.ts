import type { Person } from '@finance-wolf/shared'
import { accountMessage } from '../../lib/accounts'

type Translate = (key: string) => string

export function accountLabel(t: Translate, code: string, viewer: Person): string {
  const message = accountMessage('balances', code, viewer)
  return message ? t(message) : code
}
