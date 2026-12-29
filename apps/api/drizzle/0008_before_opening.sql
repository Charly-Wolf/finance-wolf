-- Entries dated on or before the opening (FW-070): already in its balances, or missing from them.
-- Columns are added in place: rebuilding `txn` would drop its triggers.
ALTER TABLE `txn` ADD `before_opening` text CONSTRAINT "txn_before_opening_check" CHECK(`before_opening` IS NULL OR `before_opening` IN ('included', 'forgotten'));--> statement-breakpoint
ALTER TABLE `txn` ADD `opening_id` text REFERENCES `txn`(`id`) ON DELETE restrict CONSTRAINT "txn_forgotten_opening_check" CHECK((`before_opening` IS 'forgotten') = (`opening_id` IS NOT NULL));--> statement-breakpoint
DROP TRIGGER `txn_update_only_finalize`;--> statement-breakpoint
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
	AND OLD.`before_opening` IS NEW.`before_opening`
	AND OLD.`opening_id` IS NEW.`opening_id`
	AND OLD.`created_by` IS NEW.`created_by`
	AND OLD.`created_at` IS NEW.`created_at`
)
BEGIN
	SELECT RAISE(ABORT, 'transactions are append-only; only finalization is allowed');
END;--> statement-breakpoint
DROP TRIGGER `txn_finalize_opening_rules`;--> statement-breakpoint
-- A live entry is finalized, is not a reversal and has not been reversed.
CREATE TRIGGER `txn_finalize_opening_rules`
BEFORE UPDATE OF `finalized` ON `txn`
WHEN OLD.`finalized` = 0 AND NEW.`finalized` = 1 AND NEW.`kind` <> 'reversal'
BEGIN
	SELECT CASE WHEN NEW.`kind` = 'opening' AND EXISTS (
		SELECT 1 FROM `txn` AS t
		WHERE t.`kind` = 'opening' AND t.`finalized` = 1
		  AND NOT EXISTS (SELECT 1 FROM `txn` AS r WHERE r.`reverses_id` = t.`id`)
	) THEN RAISE(ABORT, 'an opening is already live') END;
	-- Imported openings are exempt: the Excel import adjusts on top of the history it loads.
	SELECT CASE WHEN NEW.`kind` = 'opening' AND NEW.`import_event_id` IS NULL AND EXISTS (
		SELECT 1 FROM `txn` AS t
		WHERE t.`date` <= NEW.`date` AND t.`kind` <> 'reversal' AND t.`finalized` = 1
		  AND t.`before_opening` IS NULL
		  AND NOT EXISTS (SELECT 1 FROM `txn` AS r WHERE r.`reverses_id` = t.`id`)
	) THEN RAISE(ABORT, 'entries exist on or before the opening date') END;
	-- A marked entry later than the opening would count nowhere.
	SELECT CASE WHEN NEW.`kind` = 'opening' AND EXISTS (
		SELECT 1 FROM `txn` AS t
		WHERE t.`date` > NEW.`date` AND t.`kind` <> 'reversal' AND t.`finalized` = 1
		  AND t.`before_opening` IS NOT NULL
		  AND NOT EXISTS (SELECT 1 FROM `txn` AS r WHERE r.`reverses_id` = t.`id`)
	) THEN RAISE(ABORT, 'marked entries are later than the opening date') END;
	SELECT CASE WHEN NEW.`kind` <> 'opening' AND NEW.`before_opening` IS NULL AND EXISTS (
		SELECT 1 FROM `txn` AS t
		WHERE t.`kind` = 'opening' AND t.`date` >= NEW.`date` AND t.`finalized` = 1
		  AND NOT EXISTS (SELECT 1 FROM `txn` AS r WHERE r.`reverses_id` = t.`id`)
	) THEN RAISE(ABORT, 'date is on or before the opening cutoff') END;
	-- A forgotten entry must name the live opening.
	SELECT CASE WHEN NEW.`before_opening` IS NOT NULL AND (NEW.`kind` = 'opening' OR NOT EXISTS (
		SELECT 1 FROM `txn` AS t
		WHERE t.`kind` = 'opening' AND t.`date` >= NEW.`date` AND t.`finalized` = 1
		  AND (NEW.`opening_id` IS NULL OR NEW.`opening_id` = t.`id`)
		  AND NOT EXISTS (SELECT 1 FROM `txn` AS r WHERE r.`reverses_id` = t.`id`)
	)) THEN RAISE(ABORT, 'entry is not earlier than a live opening') END;
END;--> statement-breakpoint
-- Both must count or not count together, so voiding restores the previous figures.
CREATE TRIGGER `txn_finalize_reversal_mark`
BEFORE UPDATE OF `finalized` ON `txn`
WHEN OLD.`finalized` = 0 AND NEW.`finalized` = 1 AND NEW.`kind` = 'reversal'
BEGIN
	SELECT CASE WHEN EXISTS (
		SELECT 1 FROM `txn` AS t
		WHERE t.`id` = NEW.`reverses_id`
		  AND (t.`before_opening` IS NOT NEW.`before_opening` OR t.`opening_id` IS NOT NEW.`opening_id`)
	) THEN RAISE(ABORT, 'a reversal must keep the opening mark of its entry') END;
END;
