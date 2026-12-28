-- Editable expense categories (FW-064). A category is one expense account per currency, ARS and USD.
-- Columns are added in place: rebuilding `account` would drop its trigger.
CREATE TABLE `category` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`category_group` text NOT NULL,
	`icon` text DEFAULT 'more' NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	CONSTRAINT "category_group_check" CHECK("category"."category_group" IN ('sierra', 'ezeiza', 'other')),
	CONSTRAINT "category_archived_check" CHECK("category"."archived" IN (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `category_group_name_unique` ON `category` (`category_group`, `name` COLLATE NOCASE) WHERE `archived` = 0;--> statement-breakpoint
ALTER TABLE `account` ADD `category_id` text REFERENCES `category`(`id`) ON DELETE restrict CONSTRAINT "account_category_expense_check" CHECK(`category_id` IS NULL OR `kind` = 'expense');--> statement-breakpoint
CREATE UNIQUE INDEX `account_category_currency_unique` ON `account` (`category_id`, `currency`) WHERE `category_id` IS NOT NULL;--> statement-breakpoint
INSERT INTO `category` (`id`, `name`, `category_group`, `icon`) VALUES
	('00000000-0000-4000-8000-000000ca0001', 'Agua', 'sierra', 'drop'),
	('00000000-0000-4000-8000-000000ca0002', 'Luz', 'sierra', 'zap'),
	('00000000-0000-4000-8000-000000ca0003', 'ABL', 'sierra', 'building'),
	('00000000-0000-4000-8000-000000ca0004', 'ARBA', 'sierra', 'landmark'),
	('00000000-0000-4000-8000-000000ca0005', 'Municipal', 'ezeiza', 'building'),
	('00000000-0000-4000-8000-000000ca0006', 'ARBA', 'ezeiza', 'landmark'),
	('00000000-0000-4000-8000-000000ca0007', 'Arreglos de casa', 'other', 'wrench'),
	('00000000-0000-4000-8000-000000ca0008', 'Abogada y trámites', 'other', 'briefcase'),
	('00000000-0000-4000-8000-000000ca0009', 'Teléfono e internet', 'other', 'zap'),
	('00000000-0000-4000-8000-000000ca000a', 'Viajes', 'other', 'plane'),
	('00000000-0000-4000-8000-000000ca000b', 'Regalos', 'other', 'sparkle'),
	('00000000-0000-4000-8000-000000ca000c', 'Monotributo', 'other', 'file'),
	('00000000-0000-4000-8000-000000ca000d', 'Personal', 'other', 'wallet'),
	('00000000-0000-4000-8000-000000ca000e', 'Otros', 'other', 'more');
--> statement-breakpoint
UPDATE `account` SET `category_id` = '00000000-0000-4000-8000-000000ca0001' WHERE `code` = 'P:Sierra:Water';
--> statement-breakpoint
UPDATE `account` SET `category_id` = '00000000-0000-4000-8000-000000ca0002' WHERE `code` = 'P:Sierra:Coop-Electric';
--> statement-breakpoint
UPDATE `account` SET `category_id` = '00000000-0000-4000-8000-000000ca0003' WHERE `code` = 'P:Sierra:Muni';
--> statement-breakpoint
UPDATE `account` SET `category_id` = '00000000-0000-4000-8000-000000ca0004' WHERE `code` = 'P:Sierra:ARBA';
--> statement-breakpoint
UPDATE `account` SET `category_id` = '00000000-0000-4000-8000-000000ca0005' WHERE `code` = 'C:Ezeiza:Municipal';
--> statement-breakpoint
UPDATE `account` SET `category_id` = '00000000-0000-4000-8000-000000ca0006' WHERE `code` = 'C:ARBA';
--> statement-breakpoint
UPDATE `account` SET `category_id` = '00000000-0000-4000-8000-000000ca000c' WHERE `code` = 'C:Tax:Monotributo';
--> statement-breakpoint
UPDATE `account` SET `category_id` = '00000000-0000-4000-8000-000000ca000d' WHERE `code` = 'C:Personal:Other';
--> statement-breakpoint
INSERT INTO `account` (`id`, `code`, `kind`, `owner`, `currency`, `statement_key`, `archived`, `category_id`) VALUES
	('00000000-0000-4000-8000-000000000032', 'P:Sierra:Water:USD', 'expense', NULL, 'USD', NULL, 0, '00000000-0000-4000-8000-000000ca0001'),
	('00000000-0000-4000-8000-000000000033', 'P:Sierra:Coop-Electric:USD', 'expense', NULL, 'USD', NULL, 0, '00000000-0000-4000-8000-000000ca0002'),
	('00000000-0000-4000-8000-000000000034', 'P:Sierra:Muni:USD', 'expense', NULL, 'USD', NULL, 0, '00000000-0000-4000-8000-000000ca0003'),
	('00000000-0000-4000-8000-000000000035', 'P:Sierra:ARBA:USD', 'expense', NULL, 'USD', NULL, 0, '00000000-0000-4000-8000-000000ca0004'),
	('00000000-0000-4000-8000-000000000036', 'C:Ezeiza:Municipal:USD', 'expense', NULL, 'USD', NULL, 0, '00000000-0000-4000-8000-000000ca0005'),
	('00000000-0000-4000-8000-000000000037', 'C:ARBA:USD', 'expense', NULL, 'USD', NULL, 0, '00000000-0000-4000-8000-000000ca0006'),
	('00000000-0000-4000-8000-000000000038', 'Expense:Repairs', 'expense', NULL, 'ARS', NULL, 0, '00000000-0000-4000-8000-000000ca0007'),
	('00000000-0000-4000-8000-000000000039', 'Expense:Repairs:USD', 'expense', NULL, 'USD', NULL, 0, '00000000-0000-4000-8000-000000ca0007'),
	('00000000-0000-4000-8000-000000000040', 'Expense:Legal', 'expense', NULL, 'ARS', NULL, 0, '00000000-0000-4000-8000-000000ca0008'),
	('00000000-0000-4000-8000-000000000041', 'Expense:Legal:USD', 'expense', NULL, 'USD', NULL, 0, '00000000-0000-4000-8000-000000ca0008'),
	('00000000-0000-4000-8000-000000000042', 'Expense:Phone', 'expense', NULL, 'ARS', NULL, 0, '00000000-0000-4000-8000-000000ca0009'),
	('00000000-0000-4000-8000-000000000043', 'Expense:Phone:USD', 'expense', NULL, 'USD', NULL, 0, '00000000-0000-4000-8000-000000ca0009'),
	('00000000-0000-4000-8000-000000000044', 'Expense:Travel', 'expense', NULL, 'ARS', NULL, 0, '00000000-0000-4000-8000-000000ca000a'),
	('00000000-0000-4000-8000-000000000045', 'Expense:Travel:USD', 'expense', NULL, 'USD', NULL, 0, '00000000-0000-4000-8000-000000ca000a'),
	('00000000-0000-4000-8000-000000000046', 'Expense:Gifts', 'expense', NULL, 'ARS', NULL, 0, '00000000-0000-4000-8000-000000ca000b'),
	('00000000-0000-4000-8000-000000000047', 'Expense:Gifts:USD', 'expense', NULL, 'USD', NULL, 0, '00000000-0000-4000-8000-000000ca000b'),
	('00000000-0000-4000-8000-000000000048', 'C:Tax:Monotributo:USD', 'expense', NULL, 'USD', NULL, 0, '00000000-0000-4000-8000-000000ca000c'),
	('00000000-0000-4000-8000-000000000049', 'C:Personal:Other:USD', 'expense', NULL, 'USD', NULL, 0, '00000000-0000-4000-8000-000000ca000d'),
	('00000000-0000-4000-8000-000000000050', 'Expense:Other', 'expense', NULL, 'ARS', NULL, 0, '00000000-0000-4000-8000-000000ca000e'),
	('00000000-0000-4000-8000-000000000051', 'Expense:Other:USD', 'expense', NULL, 'USD', NULL, 0, '00000000-0000-4000-8000-000000ca000e');
--> statement-breakpoint
-- A category does not say who bears the cost, so one "Personal" covers both.
UPDATE `account` SET `archived` = 1 WHERE `code` = 'D:Personal:Other';
