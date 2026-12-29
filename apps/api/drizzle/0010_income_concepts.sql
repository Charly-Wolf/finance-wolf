-- Editable income concepts (FW-097). A concept is one income account per currency, ARS and USD.
-- The column is added in place: rebuilding `account` would drop its trigger.
CREATE TABLE `income_concept` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`icon` text DEFAULT 'wallet' NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	CONSTRAINT "income_concept_archived_check" CHECK("income_concept"."archived" IN (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `income_concept_name_unique` ON `income_concept` (`name` COLLATE NOCASE) WHERE `archived` = 0;--> statement-breakpoint
ALTER TABLE `account` ADD `income_concept_id` text REFERENCES `income_concept`(`id`) ON DELETE restrict CONSTRAINT "account_concept_income_check" CHECK(`income_concept_id` IS NULL OR `kind` = 'income');--> statement-breakpoint
CREATE UNIQUE INDEX `account_concept_currency_unique` ON `account` (`income_concept_id`, `currency`) WHERE `income_concept_id` IS NOT NULL;--> statement-breakpoint
INSERT INTO `income_concept` (`id`, `name`, `icon`) VALUES
	('00000000-0000-4000-8000-0000001c0001', 'Alquiler Ezeiza', 'house'),
	('00000000-0000-4000-8000-0000001c0002', 'Pensión', 'wallet'),
	('00000000-0000-4000-8000-0000001c0003', 'Intereses Banco Nación', 'landmark');
--> statement-breakpoint
UPDATE `account` SET `income_concept_id` = '00000000-0000-4000-8000-0000001c0001' WHERE `code` = 'P:Rent-Ezeiza2';
--> statement-breakpoint
UPDATE `account` SET `income_concept_id` = '00000000-0000-4000-8000-0000001c0002' WHERE `code` = 'P:Pension';
--> statement-breakpoint
INSERT INTO `account` (`id`, `code`, `kind`, `owner`, `currency`, `statement_key`, `archived`, `income_concept_id`) VALUES
	('00000000-0000-4000-8000-000000000052', 'P:Rent-Ezeiza2:USD', 'income', NULL, 'USD', NULL, 0, '00000000-0000-4000-8000-0000001c0001'),
	('00000000-0000-4000-8000-000000000053', 'P:Pension:USD', 'income', NULL, 'USD', NULL, 0, '00000000-0000-4000-8000-0000001c0002'),
	('00000000-0000-4000-8000-000000000054', 'P:BankInterest', 'income', NULL, 'ARS', NULL, 0, '00000000-0000-4000-8000-0000001c0003'),
	('00000000-0000-4000-8000-000000000055', 'P:BankInterest:USD', 'income', NULL, 'USD', NULL, 0, '00000000-0000-4000-8000-0000001c0003');
