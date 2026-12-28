INSERT INTO `account` (`id`, `code`, `kind`, `owner`, `currency`, `statement_key`, `archived`) VALUES
	('00000000-0000-4000-8000-000000000028', 'Equity:Opening:ARS', 'equity', NULL, 'ARS', NULL, 0),
	('00000000-0000-4000-8000-000000000029', 'Equity:Opening:EUR', 'equity', NULL, 'EUR', NULL, 0),
	('00000000-0000-4000-8000-000000000030', 'Equity:Opening:USD', 'equity', NULL, 'USD', NULL, 0);--> statement-breakpoint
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
		  AND NOT EXISTS (SELECT 1 FROM `txn` AS r WHERE r.`reverses_id` = t.`id`)
	) THEN RAISE(ABORT, 'entries exist on or before the opening date') END;
	SELECT CASE WHEN NEW.`kind` <> 'opening' AND EXISTS (
		SELECT 1 FROM `txn` AS t
		WHERE t.`kind` = 'opening' AND t.`date` >= NEW.`date` AND t.`finalized` = 1
		  AND NOT EXISTS (SELECT 1 FROM `txn` AS r WHERE r.`reverses_id` = t.`id`)
	) THEN RAISE(ABORT, 'date is on or before the opening cutoff') END;
END;
