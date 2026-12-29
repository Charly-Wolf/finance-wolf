-- Categories paid by turns (FW-094): only they ask for the month's turn.
-- The column is added in place: rebuilding `category` would break the references of `account`.
ALTER TABLE `category` ADD `turns` integer DEFAULT false NOT NULL CONSTRAINT "category_turns_check" CHECK(`turns` IN (0, 1));--> statement-breakpoint
-- The four services of the cabin: water, electricity, ABL and ARBA of Sierra.
UPDATE `category` SET `turns` = 1 WHERE `id` IN (
	'00000000-0000-4000-8000-000000ca0001',
	'00000000-0000-4000-8000-000000ca0002',
	'00000000-0000-4000-8000-000000ca0003',
	'00000000-0000-4000-8000-000000ca0004'
);
