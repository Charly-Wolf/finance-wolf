/** The live opening's ID: finalized and not reversed. At most one, by trigger. */
export const liveOpeningSql = `SELECT o.id FROM txn o
  WHERE o.kind = 'opening' AND o.finalized = 1
    AND NOT EXISTS (SELECT 1 FROM txn v WHERE v.reverses_id = o.id)
  LIMIT 1`

export async function readLiveOpeningId(db: D1Database): Promise<string | null> {
  return (await db.prepare(liveOpeningSql).first<{ id: string }>())?.id ?? null
}
