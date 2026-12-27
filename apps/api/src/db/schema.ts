import { sql } from 'drizzle-orm'
import {
  check,
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core'

export const appMeta = sqliteTable('app_meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
})

export const auditLog = sqliteTable(
  'audit_log',
  {
    id: text('id').primaryKey(),
    at: text('at').notNull(),
    actorEmail: text('actor_email').notNull(),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    entityId: text('entity_id').notNull(),
    data: text('data').notNull(),
  },
  (table) => [index('audit_log_entity_id_idx').on(table.entityId)],
)

export const account = sqliteTable(
  'account',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull().unique(),
    kind: text('kind', { enum: ['asset', 'income', 'expense', 'fx', 'equity'] }).notNull(),
    owner: text('owner', { enum: ['C', 'D', 'P'] }),
    currency: text('currency', { enum: ['ARS', 'USD', 'EUR'] }).notNull(),
    statementKey: text('statement_key'),
    archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
  },
  (table) => [
    check(
      'account_kind_owner_check',
      sql`(${table.kind} = 'asset' AND ${table.owner} IS NOT NULL) OR (${table.kind} <> 'asset' AND ${table.owner} IS NULL)`,
    ),
    check('account_owner_check', sql`${table.owner} IS NULL OR ${table.owner} IN ('C', 'D', 'P')`),
    check(
      'account_kind_check',
      sql`${table.kind} IN ('asset', 'income', 'expense', 'fx', 'equity')`,
    ),
    check('account_currency_check', sql`${table.currency} IN ('ARS', 'USD', 'EUR')`),
    check('account_archived_check', sql`${table.archived} IN (0, 1)`),
  ],
)

export const txn = sqliteTable(
  'txn',
  {
    id: text('id').primaryKey(),
    date: text('date').notNull(),
    kind: text('kind', {
      enum: ['expense', 'income', 'transfer', 'fx', 'settlement', 'reversal', 'opening'],
    }).notNull(),
    description: text('description').notNull(),
    fxRate: text('fx_rate'),
    fxSource: text('fx_source'),
    instanceId: text('instance_id'),
    reversesId: text('reverses_id').unique(),
    importEventId: text('import_event_id').unique(),
    requestHash: text('request_hash'),
    finalized: integer('finalized', { mode: 'boolean' }).notNull().default(false),
    createdBy: text('created_by').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    foreignKey({
      name: 'txn_reverses_id_fk',
      columns: [table.reversesId],
      foreignColumns: [table.id],
    }).onDelete('restrict'),
    check(
      'txn_kind_check',
      sql`${table.kind} IN ('expense', 'income', 'transfer', 'fx', 'settlement', 'reversal', 'opening')`,
    ),
    check('txn_finalized_check', sql`${table.finalized} IN (0, 1)`),
  ],
)

export const posting = sqliteTable(
  'posting',
  {
    txnId: text('txn_id')
      .notNull()
      .references(() => txn.id, { onDelete: 'restrict' }),
    accountId: text('account_id')
      .notNull()
      .references(() => account.id, { onDelete: 'restrict' }),
    amountMinor: integer('amount_minor').notNull(),
    currency: text('currency', { enum: ['ARS', 'USD', 'EUR'] }).notNull(),
  },
  (table) => [
    index('posting_txn_id_idx').on(table.txnId),
    index('posting_account_id_idx').on(table.accountId),
    check('posting_currency_check', sql`${table.currency} IN ('ARS', 'USD', 'EUR')`),
    check('posting_amount_integer_check', sql`typeof(${table.amountMinor}) = 'integer'`),
  ],
)

export const allocation = sqliteTable(
  'allocation',
  {
    txnId: text('txn_id')
      .notNull()
      .references(() => txn.id, { onDelete: 'restrict' }),
    currency: text('currency', { enum: ['ARS', 'USD', 'EUR'] }).notNull(),
    person: text('person', { enum: ['C', 'D'] }).notNull(),
    shareMinor: integer('share_minor').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.txnId, table.currency, table.person] }),
    check('allocation_currency_check', sql`${table.currency} IN ('ARS', 'USD', 'EUR')`),
    check('allocation_person_check', sql`${table.person} IN ('C', 'D')`),
    check('allocation_share_integer_check', sql`typeof(${table.shareMinor}) = 'integer'`),
  ],
)
