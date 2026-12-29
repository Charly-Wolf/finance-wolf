import { config } from 'zod'

// Zod looks for `eval` to compile its schemas, which the content policy of the page reports as a
// violation. It decides when a schema is created, so index.ts imports this file first.
config({ jitless: true })
