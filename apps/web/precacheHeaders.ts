import { createHash } from 'node:crypto'

type Entry = { url: string; revision: string | null; size: number }

/**
 * The service worker keeps index.html with the headers it came with, and fetches it again only when
 * its revision changes. This makes the revision depend on the `_headers` file too.
 */
export function withHeadersRevision(entries: Entry[], headers: string): Entry[] {
  return entries.map((entry) =>
    entry.url === 'index.html'
      ? {
          ...entry,
          revision: createHash('sha256')
            .update(`${entry.revision}\n${headers}`)
            .digest('hex')
            .slice(0, 32),
        }
      : entry,
  )
}
