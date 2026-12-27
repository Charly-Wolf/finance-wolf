export interface Health {
  status: 'ok'
  db: 'ok' | 'error'
}

export async function fetchHealth(): Promise<Health> {
  const response = await fetch('/api/health')
  return (await response.json()) as Health
}
