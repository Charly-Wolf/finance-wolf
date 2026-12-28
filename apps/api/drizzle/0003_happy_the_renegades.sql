CREATE TABLE `biller` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`portal_url` text,
	`parser_key` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `biller_code_unique` ON `biller` (`code`);--> statement-breakpoint
CREATE TABLE `obligation_instance` (
	`id` text PRIMARY KEY NOT NULL,
	`template_id` text NOT NULL,
	`period` text NOT NULL,
	`due_date` text NOT NULL,
	`expected_minor` integer,
	`responsible` text NOT NULL,
	`flags` text DEFAULT '{}' NOT NULL,
	`note` text,
	`import_event_id` text,
	FOREIGN KEY (`template_id`) REFERENCES `obligation_template`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "obligation_instance_responsible_check" CHECK("obligation_instance"."responsible" IN ('C', 'D')),
	CONSTRAINT "obligation_instance_expected_minor_check" CHECK("obligation_instance"."expected_minor" IS NULL OR typeof("obligation_instance"."expected_minor") = 'integer')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `obligation_instance_import_event_id_unique` ON `obligation_instance` (`import_event_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `obligation_instance_template_period_unique` ON `obligation_instance` (`template_id`,`period`);--> statement-breakpoint
CREATE INDEX `obligation_instance_due_date_idx` ON `obligation_instance` (`due_date`);--> statement-breakpoint
CREATE TABLE `obligation_resolution` (
	`instance_id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`txn_id` text,
	`resolved_by` text NOT NULL,
	`resolved_at` text NOT NULL,
	FOREIGN KEY (`instance_id`) REFERENCES `obligation_instance`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`txn_id`) REFERENCES `txn`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "obligation_resolution_kind_check" CHECK("obligation_resolution"."kind" IN ('paid', 'skipped')),
	CONSTRAINT "obligation_resolution_transaction_check" CHECK(("obligation_resolution"."kind" = 'paid' AND "obligation_resolution"."txn_id" IS NOT NULL) OR ("obligation_resolution"."kind" = 'skipped' AND "obligation_resolution"."txn_id" IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `obligation_resolution_txn_id_unique` ON `obligation_resolution` (`txn_id`);--> statement-breakpoint
CREATE TABLE `obligation_template` (
	`id` text PRIMARY KEY NOT NULL,
	`property_id` text NOT NULL,
	`biller_id` text NOT NULL,
	`kind` text NOT NULL,
	`label` text NOT NULL,
	`reference` text,
	`schedule` text NOT NULL,
	`allocation_rule` text NOT NULL,
	`split` text,
	`expense_account_id` text NOT NULL,
	`currency` text NOT NULL,
	`active_from` text,
	`active_to` text,
	FOREIGN KEY (`property_id`) REFERENCES `property`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`biller_id`) REFERENCES `biller`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`expense_account_id`) REFERENCES `account`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "obligation_template_kind_check" CHECK("obligation_template"."kind" IN ('payment', 'invoice')),
	CONSTRAINT "obligation_template_allocation_rule_check" CHECK("obligation_template"."allocation_rule" IN ('rotation', 'shared', 'split', 'carlos', 'daniela')),
	CONSTRAINT "obligation_template_split_check" CHECK(("obligation_template"."allocation_rule" = 'split' AND "obligation_template"."split" IS NOT NULL) OR ("obligation_template"."allocation_rule" <> 'split' AND "obligation_template"."split" IS NULL)),
	CONSTRAINT "obligation_template_currency_check" CHECK("obligation_template"."currency" IN ('ARS', 'USD', 'EUR')),
	CONSTRAINT "obligation_template_active_range_check" CHECK("obligation_template"."active_to" IS NULL OR "obligation_template"."active_from" IS NULL OR "obligation_template"."active_to" >= "obligation_template"."active_from")
);
--> statement-breakpoint
CREATE INDEX `obligation_template_property_id_idx` ON `obligation_template` (`property_id`);--> statement-breakpoint
CREATE INDEX `obligation_template_biller_id_idx` ON `obligation_template` (`biller_id`);--> statement-breakpoint
CREATE INDEX `obligation_template_expense_account_id_idx` ON `obligation_template` (`expense_account_id`);--> statement-breakpoint
CREATE TABLE `property` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`owner` text NOT NULL,
	`partida` text,
	`nomenclatura` text,
	`identifiers` text DEFAULT '{}' NOT NULL,
	`notes` text,
	CONSTRAINT "property_owner_check" CHECK("property"."owner" IN ('C', 'P'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `property_code_unique` ON `property` (`code`);--> statement-breakpoint
CREATE TABLE `rotation` (
	`period` text PRIMARY KEY NOT NULL,
	`responsible` text NOT NULL,
	CONSTRAINT "rotation_responsible_check" CHECK("rotation"."responsible" IN ('C', 'D'))
);
