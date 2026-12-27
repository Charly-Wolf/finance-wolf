CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`kind` text NOT NULL,
	`owner` text,
	`currency` text NOT NULL,
	`statement_key` text,
	`archived` integer DEFAULT false NOT NULL,
	CONSTRAINT "account_kind_owner_check" CHECK(("account"."kind" = 'asset' AND "account"."owner" IS NOT NULL) OR ("account"."kind" <> 'asset' AND "account"."owner" IS NULL)),
	CONSTRAINT "account_owner_check" CHECK("account"."owner" IS NULL OR "account"."owner" IN ('C', 'D', 'P')),
	CONSTRAINT "account_kind_check" CHECK("account"."kind" IN ('asset', 'income', 'expense', 'fx', 'equity')),
	CONSTRAINT "account_currency_check" CHECK("account"."currency" IN ('ARS', 'USD', 'EUR')),
	CONSTRAINT "account_archived_check" CHECK("account"."archived" IN (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `account_code_unique` ON `account` (`code`);--> statement-breakpoint
CREATE TABLE `allocation` (
	`txn_id` text NOT NULL,
	`currency` text NOT NULL,
	`person` text NOT NULL,
	`share_minor` integer NOT NULL,
	PRIMARY KEY(`txn_id`, `currency`, `person`),
	FOREIGN KEY (`txn_id`) REFERENCES `txn`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "allocation_currency_check" CHECK("allocation"."currency" IN ('ARS', 'USD', 'EUR')),
	CONSTRAINT "allocation_person_check" CHECK("allocation"."person" IN ('C', 'D')),
	CONSTRAINT "allocation_share_integer_check" CHECK(typeof("allocation"."share_minor") = 'integer')
);
--> statement-breakpoint
CREATE TABLE `posting` (
	`txn_id` text NOT NULL,
	`account_id` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`currency` text NOT NULL,
	FOREIGN KEY (`txn_id`) REFERENCES `txn`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "posting_currency_check" CHECK("posting"."currency" IN ('ARS', 'USD', 'EUR')),
	CONSTRAINT "posting_amount_integer_check" CHECK(typeof("posting"."amount_minor") = 'integer')
);
--> statement-breakpoint
CREATE INDEX `posting_txn_id_idx` ON `posting` (`txn_id`);--> statement-breakpoint
CREATE INDEX `posting_account_id_idx` ON `posting` (`account_id`);--> statement-breakpoint
CREATE TABLE `txn` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`kind` text NOT NULL,
	`description` text NOT NULL,
	`fx_rate` text,
	`fx_source` text,
	`instance_id` text,
	`reverses_id` text,
	`import_event_id` text,
	`request_hash` text,
	`finalized` integer DEFAULT false NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`reverses_id`) REFERENCES `txn`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "txn_kind_check" CHECK("txn"."kind" IN ('expense', 'income', 'transfer', 'fx', 'settlement', 'reversal', 'opening')),
	CONSTRAINT "txn_finalized_check" CHECK("txn"."finalized" IN (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `txn_reverses_id_unique` ON `txn` (`reverses_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `txn_import_event_id_unique` ON `txn` (`import_event_id`);--> statement-breakpoint
INSERT INTO `account` (`id`, `code`, `kind`, `owner`, `currency`, `statement_key`, `archived`) VALUES
	('00000000-0000-4000-8000-000000000001', 'C:ARBA', 'expense', NULL, 'ARS', NULL, 0),
	('00000000-0000-4000-8000-000000000002', 'C:BancoNacion:USD:Carlos', 'asset', 'C', 'USD', NULL, 0),
	('00000000-0000-4000-8000-000000000003', 'C:Ezeiza:Municipal', 'expense', NULL, 'ARS', NULL, 0),
	('00000000-0000-4000-8000-000000000004', 'C:Galicia:ARS', 'asset', 'C', 'ARS', NULL, 0),
	('00000000-0000-4000-8000-000000000005', 'C:Galicia:USD', 'asset', 'C', 'USD', NULL, 0),
	('00000000-0000-4000-8000-000000000006', 'C:MercadoPago:ARS', 'asset', 'C', 'ARS', NULL, 0),
	('00000000-0000-4000-8000-000000000007', 'C:MercadoPago:USD', 'asset', 'C', 'USD', NULL, 0),
	('00000000-0000-4000-8000-000000000008', 'C:Personal:Other', 'expense', NULL, 'ARS', NULL, 0),
	('00000000-0000-4000-8000-000000000009', 'C:Rent-Apartment', 'income', NULL, 'ARS', NULL, 0),
	('00000000-0000-4000-8000-000000000010', 'C:Tax:Monotributo', 'expense', NULL, 'ARS', NULL, 0),
	('00000000-0000-4000-8000-000000000011', 'C:Unreconciled:ARS', 'asset', 'C', 'ARS', NULL, 0),
	('00000000-0000-4000-8000-000000000012', 'C:Unreconciled:EUR', 'asset', 'C', 'EUR', NULL, 0),
	('00000000-0000-4000-8000-000000000013', 'C:Unreconciled:USD', 'asset', 'C', 'USD', NULL, 0),
	('00000000-0000-4000-8000-000000000014', 'D:Personal:Other', 'expense', NULL, 'ARS', NULL, 0),
	('00000000-0000-4000-8000-000000000015', 'D:Unreconciled:ARS', 'asset', 'D', 'ARS', NULL, 0),
	('00000000-0000-4000-8000-000000000016', 'D:Unreconciled:EUR', 'asset', 'D', 'EUR', NULL, 0),
	('00000000-0000-4000-8000-000000000017', 'D:Unreconciled:USD', 'asset', 'D', 'USD', NULL, 0),
	('00000000-0000-4000-8000-000000000018', 'FX:ARS', 'fx', NULL, 'ARS', NULL, 0),
	('00000000-0000-4000-8000-000000000019', 'FX:USD', 'fx', NULL, 'USD', NULL, 0),
	('00000000-0000-4000-8000-000000000020', 'P:BancoNacion:ARS', 'asset', 'P', 'ARS', NULL, 0),
	('00000000-0000-4000-8000-000000000021', 'P:BancoNacion:USD:Shared', 'asset', 'P', 'USD', NULL, 0),
	('00000000-0000-4000-8000-000000000022', 'P:Pension', 'income', NULL, 'ARS', NULL, 0),
	('00000000-0000-4000-8000-000000000023', 'P:Rent-Ezeiza2', 'income', NULL, 'ARS', NULL, 0),
	('00000000-0000-4000-8000-000000000024', 'P:Sierra:ARBA', 'expense', NULL, 'ARS', NULL, 0),
	('00000000-0000-4000-8000-000000000025', 'P:Sierra:Coop-Electric', 'expense', NULL, 'ARS', NULL, 0),
	('00000000-0000-4000-8000-000000000026', 'P:Sierra:Muni', 'expense', NULL, 'ARS', NULL, 0);--> statement-breakpoint
CREATE TRIGGER `txn_insert_draft_only`
BEFORE INSERT ON `txn`
WHEN NEW.`finalized` <> 0
BEGIN
	SELECT RAISE(ABORT, 'transactions must be inserted as drafts');
END;--> statement-breakpoint
CREATE TRIGGER `txn_finalize_validate`
BEFORE UPDATE OF `finalized` ON `txn`
WHEN OLD.`finalized` = 0 AND NEW.`finalized` = 1
BEGIN
	SELECT CASE WHEN NOT EXISTS (
		SELECT 1 FROM `posting` WHERE `txn_id` = NEW.`id`
	) THEN RAISE(ABORT, 'transaction must contain postings') END;
	SELECT CASE WHEN EXISTS (
		SELECT `currency`
		FROM `posting`
		WHERE `txn_id` = NEW.`id`
		GROUP BY `currency`
		HAVING SUM(`amount_minor`) <> 0
	) THEN RAISE(ABORT, 'postings must sum to zero per currency') END;
	SELECT CASE WHEN EXISTS (
		SELECT 1
		FROM `posting` AS p
		LEFT JOIN `account` AS a ON a.`id` = p.`account_id`
		WHERE p.`txn_id` = NEW.`id`
		  AND (a.`id` IS NULL OR p.`currency` <> a.`currency`)
	) THEN RAISE(ABORT, 'posting currency must match its account') END;
	SELECT CASE WHEN EXISTS (
		SELECT 1
		FROM (
			SELECT p.`currency`
			FROM `posting` AS p
			JOIN `account` AS a ON a.`id` = p.`account_id`
			WHERE p.`txn_id` = NEW.`id` AND a.`kind` <> 'asset'
			UNION
			SELECT `currency`
			FROM `allocation`
			WHERE `txn_id` = NEW.`id`
		) AS currencies
		LEFT JOIN (
			SELECT p.`currency`, SUM(p.`amount_minor`) AS total
			FROM `posting` AS p
			JOIN `account` AS a ON a.`id` = p.`account_id`
			WHERE p.`txn_id` = NEW.`id` AND a.`kind` <> 'asset'
			GROUP BY p.`currency`
		) AS non_asset USING (`currency`)
		LEFT JOIN (
			SELECT `currency`, SUM(`share_minor`) AS total
			FROM `allocation`
			WHERE `txn_id` = NEW.`id`
			GROUP BY `currency`
		) AS allocated USING (`currency`)
		WHERE COALESCE(non_asset.`total`, 0) <> COALESCE(allocated.`total`, 0)
	) THEN RAISE(ABORT, 'allocation shares must match non-asset postings') END;
END;--> statement-breakpoint
CREATE TRIGGER `txn_update_only_finalize`
BEFORE UPDATE ON `txn`
WHEN NOT (
	OLD.`finalized` = 0 AND NEW.`finalized` = 1
	AND OLD.`id` IS NEW.`id`
	AND OLD.`date` IS NEW.`date`
	AND OLD.`kind` IS NEW.`kind`
	AND OLD.`description` IS NEW.`description`
	AND OLD.`fx_rate` IS NEW.`fx_rate`
	AND OLD.`fx_source` IS NEW.`fx_source`
	AND OLD.`instance_id` IS NEW.`instance_id`
	AND OLD.`reverses_id` IS NEW.`reverses_id`
	AND OLD.`import_event_id` IS NEW.`import_event_id`
	AND OLD.`request_hash` IS NEW.`request_hash`
	AND OLD.`created_by` IS NEW.`created_by`
	AND OLD.`created_at` IS NEW.`created_at`
)
BEGIN
	SELECT RAISE(ABORT, 'transactions are append-only; only finalization is allowed');
END;--> statement-breakpoint
CREATE TRIGGER `txn_no_delete`
BEFORE DELETE ON `txn`
BEGIN
	SELECT RAISE(ABORT, 'transactions are append-only');
END;--> statement-breakpoint
CREATE TRIGGER `posting_no_finalized_insert`
BEFORE INSERT ON `posting`
WHEN EXISTS (
	SELECT 1 FROM `txn` WHERE `id` = NEW.`txn_id` AND `finalized` = 1
)
BEGIN
	SELECT RAISE(ABORT, 'cannot add postings to a finalized transaction');
END;--> statement-breakpoint
CREATE TRIGGER `posting_no_update`
BEFORE UPDATE ON `posting`
BEGIN
	SELECT RAISE(ABORT, 'postings are append-only');
END;--> statement-breakpoint
CREATE TRIGGER `posting_no_delete`
BEFORE DELETE ON `posting`
BEGIN
	SELECT RAISE(ABORT, 'postings are append-only');
END;--> statement-breakpoint
CREATE TRIGGER `allocation_no_finalized_insert`
BEFORE INSERT ON `allocation`
WHEN EXISTS (
	SELECT 1 FROM `txn` WHERE `id` = NEW.`txn_id` AND `finalized` = 1
)
BEGIN
	SELECT RAISE(ABORT, 'cannot add allocations to a finalized transaction');
END;--> statement-breakpoint
CREATE TRIGGER `allocation_no_update`
BEFORE UPDATE ON `allocation`
BEGIN
	SELECT RAISE(ABORT, 'allocations are append-only');
END;--> statement-breakpoint
CREATE TRIGGER `allocation_no_delete`
BEFORE DELETE ON `allocation`
BEGIN
	SELECT RAISE(ABORT, 'allocations are append-only');
END;--> statement-breakpoint
CREATE TRIGGER `account_financial_fields_immutable`
BEFORE UPDATE OF `owner`, `kind`, `currency` ON `account`
WHEN EXISTS (
	SELECT 1 FROM `posting` WHERE `account_id` = OLD.`id`
)
AND (
	OLD.`owner` IS NOT NEW.`owner`
	OR OLD.`kind` IS NOT NEW.`kind`
	OR OLD.`currency` IS NOT NEW.`currency`
)
BEGIN
	SELECT RAISE(ABORT, 'account owner, kind, and currency are immutable after posting');
END;