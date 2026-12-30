import { sql } from 'drizzle-orm'
import {
  check,
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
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

export const categoryGroup = sqliteTable(
  'category_group',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
  },
  // Names are compared without case by the migration (COLLATE NOCASE).
  (table) => [uniqueIndex('category_group_table_name_unique').on(table.name)],
)

export const category = sqliteTable(
  'category',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    /** The fixed groups there were before; nothing reads it, `groupId` replaced it. */
    group: text('category_group', { enum: ['sierra', 'ezeiza', 'other'] }).notNull(),
    groupId: text('group_id').references(() => categoryGroup.id, { onDelete: 'restrict' }),
    /** Who the entry form offers it to; null for both. */
    usedBy: text('used_by', { enum: ['C', 'D'] }),
    icon: text('icon').notNull().default('more'),
    archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
    /** Paid by the month's turn: from an own account, whoever has it bears the total. */
    turns: integer('turns', { mode: 'boolean' }).notNull().default(false),
  },
  (table) => [
    // Names are compared without case by the migration (COLLATE NOCASE).
    uniqueIndex('category_name_in_group_unique')
      .on(table.groupId, table.name)
      .where(sql`${table.archived} = 0`),
    check('category_group_check', sql`${table.group} IN ('sierra', 'ezeiza', 'other')`),
    check('category_archived_check', sql`${table.archived} IN (0, 1)`),
    check('category_turns_check', sql`${table.turns} IN (0, 1)`),
    check('category_used_by_check', sql`${table.usedBy} IN ('C', 'D')`),
  ],
)

/** What an income is for. Like a category, one account per currency; always split 50/50. */
export const incomeConcept = sqliteTable(
  'income_concept',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    icon: text('icon').notNull().default('wallet'),
    archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
  },
  (table) => [
    // Names are compared without case by the migration (COLLATE NOCASE).
    uniqueIndex('income_concept_name_unique')
      .on(table.name)
      .where(sql`${table.archived} = 0`),
    check('income_concept_archived_check', sql`${table.archived} IN (0, 1)`),
  ],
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
    categoryId: text('category_id').references(() => category.id, { onDelete: 'restrict' }),
    incomeConceptId: text('income_concept_id').references(() => incomeConcept.id, {
      onDelete: 'restrict',
    }),
  },
  (table) => [
    uniqueIndex('account_category_currency_unique')
      .on(table.categoryId, table.currency)
      .where(sql`${table.categoryId} IS NOT NULL`),
    check(
      'account_category_expense_check',
      sql`${table.categoryId} IS NULL OR ${table.kind} = 'expense'`,
    ),
    uniqueIndex('account_concept_currency_unique')
      .on(table.incomeConceptId, table.currency)
      .where(sql`${table.incomeConceptId} IS NOT NULL`),
    check(
      'account_concept_income_check',
      sql`${table.incomeConceptId} IS NULL OR ${table.kind} = 'income'`,
    ),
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
    beforeOpening: text('before_opening', { enum: ['included', 'forgotten'] }),
    /** The opening a forgotten entry was missing from. */
    openingId: text('opening_id'),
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
    foreignKey({
      name: 'txn_opening_id_fk',
      columns: [table.openingId],
      foreignColumns: [table.id],
    }).onDelete('restrict'),
    check(
      'txn_before_opening_check',
      sql`${table.beforeOpening} IS NULL OR ${table.beforeOpening} IN ('included', 'forgotten')`,
    ),
    check(
      'txn_forgotten_opening_check',
      sql`(${table.beforeOpening} IS 'forgotten') = (${table.openingId} IS NOT NULL)`,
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

/** What the bank showed for one account on a day, next to what the app said. Append-only. */
export const bankCheck = sqliteTable(
  'bank_check',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id')
      .notNull()
      .references(() => account.id, { onDelete: 'restrict' }),
    date: text('date').notNull(),
    bankMinor: integer('bank_minor').notNull(),
    appMinor: integer('app_minor').notNull(),
    createdBy: text('created_by').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [
    index('bank_check_account_id_idx').on(table.accountId),
    check(
      'bank_check_bank_minor_check',
      sql`typeof(${table.bankMinor}) = 'integer' AND ${table.bankMinor} >= 0`,
    ),
    check('bank_check_app_minor_check', sql`typeof(${table.appMinor}) = 'integer'`),
  ],
)

export const property = sqliteTable(
  'property',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    owner: text('owner', { enum: ['C', 'P'] }).notNull(),
    partida: text('partida'),
    nomenclatura: text('nomenclatura'),
    identifiers: text('identifiers').notNull().default('{}'),
    notes: text('notes'),
  },
  (table) => [check('property_owner_check', sql`${table.owner} IN ('C', 'P')`)],
)

export const biller = sqliteTable('biller', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  portalUrl: text('portal_url'),
  parserKey: text('parser_key'),
})

export const obligationTemplate = sqliteTable(
  'obligation_template',
  {
    id: text('id').primaryKey(),
    propertyId: text('property_id')
      .notNull()
      .references(() => property.id, { onDelete: 'restrict' }),
    billerId: text('biller_id')
      .notNull()
      .references(() => biller.id, { onDelete: 'restrict' }),
    kind: text('kind', { enum: ['payment', 'invoice'] }).notNull(),
    label: text('label').notNull(),
    reference: text('reference'),
    schedule: text('schedule').notNull(),
    allocationRule: text('allocation_rule', {
      enum: ['rotation', 'shared', 'split', 'carlos', 'daniela'],
    }).notNull(),
    split: text('split'),
    expenseAccountId: text('expense_account_id')
      .notNull()
      .references(() => account.id, { onDelete: 'restrict' }),
    currency: text('currency', { enum: ['ARS', 'USD', 'EUR'] }).notNull(),
    activeFrom: text('active_from'),
    activeTo: text('active_to'),
  },
  (table) => [
    index('obligation_template_property_id_idx').on(table.propertyId),
    index('obligation_template_biller_id_idx').on(table.billerId),
    index('obligation_template_expense_account_id_idx').on(table.expenseAccountId),
    check('obligation_template_kind_check', sql`${table.kind} IN ('payment', 'invoice')`),
    check(
      'obligation_template_allocation_rule_check',
      sql`${table.allocationRule} IN ('rotation', 'shared', 'split', 'carlos', 'daniela')`,
    ),
    check(
      'obligation_template_split_check',
      sql`(${table.allocationRule} = 'split' AND ${table.split} IS NOT NULL) OR (${table.allocationRule} <> 'split' AND ${table.split} IS NULL)`,
    ),
    check('obligation_template_currency_check', sql`${table.currency} IN ('ARS', 'USD', 'EUR')`),
    check(
      'obligation_template_active_range_check',
      sql`${table.activeTo} IS NULL OR ${table.activeFrom} IS NULL OR ${table.activeTo} >= ${table.activeFrom}`,
    ),
  ],
)

export const rotation = sqliteTable(
  'rotation',
  {
    period: text('period').primaryKey(),
    responsible: text('responsible', { enum: ['C', 'D'] }).notNull(),
  },
  (table) => [check('rotation_responsible_check', sql`${table.responsible} IN ('C', 'D')`)],
)

export const obligationInstance = sqliteTable(
  'obligation_instance',
  {
    id: text('id').primaryKey(),
    templateId: text('template_id')
      .notNull()
      .references(() => obligationTemplate.id, { onDelete: 'restrict' }),
    period: text('period').notNull(),
    dueDate: text('due_date').notNull(),
    expectedMinor: integer('expected_minor'),
    responsible: text('responsible', { enum: ['C', 'D'] }).notNull(),
    flags: text('flags').notNull().default('{}'),
    note: text('note'),
    importEventId: text('import_event_id').unique(),
  },
  (table) => [
    uniqueIndex('obligation_instance_template_period_unique').on(table.templateId, table.period),
    index('obligation_instance_due_date_idx').on(table.dueDate),
    check('obligation_instance_responsible_check', sql`${table.responsible} IN ('C', 'D')`),
    check(
      'obligation_instance_expected_minor_check',
      sql`${table.expectedMinor} IS NULL OR typeof(${table.expectedMinor}) = 'integer'`,
    ),
  ],
)

export const obligationResolution = sqliteTable(
  'obligation_resolution',
  {
    instanceId: text('instance_id')
      .primaryKey()
      .references(() => obligationInstance.id, { onDelete: 'restrict' }),
    kind: text('kind', { enum: ['paid', 'skipped'] }).notNull(),
    txnId: text('txn_id')
      .unique()
      .references(() => txn.id, { onDelete: 'restrict' }),
    resolvedBy: text('resolved_by').notNull(),
    resolvedAt: text('resolved_at').notNull(),
  },
  (table) => [
    check('obligation_resolution_kind_check', sql`${table.kind} IN ('paid', 'skipped')`),
    check(
      'obligation_resolution_transaction_check',
      sql`(${table.kind} = 'paid' AND ${table.txnId} IS NOT NULL) OR (${table.kind} = 'skipped' AND ${table.txnId} IS NULL)`,
    ),
  ],
)
