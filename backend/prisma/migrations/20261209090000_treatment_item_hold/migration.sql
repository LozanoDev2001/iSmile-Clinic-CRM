-- Procedures on hold and one visit per procedure (Phase 4 of TREATMENT_PLANS_UPGRADE_PLAN.md, rev. 2 §R4). Additive.
-- status_reason: why a procedure was put on hold (status 'on_hold'); NULL otherwise.
-- The unique index stops a visit (encounter) being recorded twice against the same procedure. Top-level rows have
-- parent_item_id NULL, and MySQL/MariaDB allow repeated NULLs in a unique index, so they are unaffected.
-- Checked before release: SELECT parent_item_id, encounter_id, COUNT(*) FROM treatment_items
--   WHERE parent_item_id IS NOT NULL GROUP BY 1, 2 HAVING COUNT(*) > 1;  -- must return no rows
--
-- Rollback:
--   DROP INDEX `treatment_items_session_visit` ON `treatment_items`;
--   UPDATE `treatment_items` SET `status` = IF(EXISTS (SELECT 1 FROM (SELECT parent_item_id FROM `treatment_items`) s WHERE s.parent_item_id = `treatment_items`.id), 'in_progress', 'planned') WHERE `status` = 'on_hold';
--   ALTER TABLE `treatment_items` DROP COLUMN `status_reason`;

ALTER TABLE `treatment_items` ADD COLUMN `status_reason` VARCHAR(255) NULL;

CREATE UNIQUE INDEX `treatment_items_session_visit` ON `treatment_items`(`parent_item_id`, `encounter_id`);
