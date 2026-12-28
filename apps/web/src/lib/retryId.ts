/** Keeps the client ID of a write while the same request is retried, so the API can replay it. */
export function createRetryId() {
  let last: { key: string; id: string } | undefined
  return {
    idFor(key: string): string {
      if (last?.key !== key) last = { key, id: crypto.randomUUID() }
      return last.id
    },
    reset(): void {
      last = undefined
    },
  }
}
