import { accountKey } from '../../lib/accounts'

type Translate = (key: string) => string

export function accountLabel(t: Translate, code: string): string {
  const key = accountKey(code)
  return key ? t(`balances.accounts.${key}`) : code
}
