-- Category groups that can be edited, and who each category is offered to.
-- Written by hand: drizzle would rebuild `category`, which the accounts point to. Only columns are added,
-- so `category_group` stays, no longer read.
CREATE TABLE `category_group` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `category_group_table_name_unique` ON `category_group` (`name` COLLATE NOCASE);--> statement-breakpoint
-- The names are the owner's (2026-12-30): the old Ezeiza is Carlos's apartment, the house is new.
INSERT INTO `category_group` (`id`, `name`) VALUES
	('sierra', 'Sierra'),
	('ezeiza', 'Depto Ezeiza Carlos'),
	('other', 'Otros'),
	('00000000-0000-4000-8000-0000009c0001', 'Casa Ezeiza');
--> statement-breakpoint
ALTER TABLE `category` ADD `group_id` text REFERENCES `category_group`(`id`) ON DELETE restrict;--> statement-breakpoint
UPDATE `category` SET `group_id` = `category_group`;--> statement-breakpoint
ALTER TABLE `category` ADD `used_by` text CONSTRAINT "category_used_by_check" CHECK(`used_by` IN ('C', 'D'));--> statement-breakpoint
DROP INDEX `category_group_name_unique`;--> statement-breakpoint
CREATE UNIQUE INDEX `category_name_in_group_unique` ON `category` (`group_id`, `name` COLLATE NOCASE) WHERE `archived` = 0;
