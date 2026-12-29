-- Checks against the bank (FW-083): what the bank showed for an account and what the app said then.
CREATE TABLE `bank_check` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`date` text NOT NULL,
	`bank_minor` integer NOT NULL,
	`app_minor` integer NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "bank_check_bank_minor_check" CHECK(typeof("bank_check"."bank_minor") = 'integer' AND "bank_check"."bank_minor" >= 0),
	CONSTRAINT "bank_check_app_minor_check" CHECK(typeof("bank_check"."app_minor") = 'integer')
);
--> statement-breakpoint
CREATE INDEX `bank_check_account_id_idx` ON `bank_check` (`account_id`);--> statement-breakpoint
CREATE TRIGGER `bank_check_no_update`
BEFORE UPDATE ON `bank_check`
BEGIN
	SELECT RAISE(ABORT, 'bank checks are append-only');
END;--> statement-breakpoint
CREATE TRIGGER `bank_check_no_delete`
BEFORE DELETE ON `bank_check`
BEGIN
	SELECT RAISE(ABORT, 'bank checks are append-only');
END;--> statement-breakpoint
-- What a difference is recorded as when the bank has less.
INSERT INTO `category` (`id`, `name`, `category_group`, `icon`) VALUES
	('00000000-0000-4000-8000-000000ca000f', 'Gastos bancarios', 'other', 'landmark');
--> statement-breakpoint
INSERT INTO `account` (`id`, `code`, `kind`, `owner`, `currency`, `statement_key`, `archived`, `category_id`) VALUES
	('00000000-0000-4000-8000-000000000056', 'Expense:BankFees', 'expense', NULL, 'ARS', NULL, 0, '00000000-0000-4000-8000-000000ca000f'),
	('00000000-0000-4000-8000-000000000057', 'Expense:BankFees:USD', 'expense', NULL, 'USD', NULL, 0, '00000000-0000-4000-8000-000000ca000f');
