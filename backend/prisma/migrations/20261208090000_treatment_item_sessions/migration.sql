-- Procedures and sessions on treatment items (Phase 3 of TREATMENT_PLANS_UPGRADE_PLAN.md). Additive.
-- A procedure that takes several visits keeps one parent row; each visit adds a child row (parent_item_id set,
-- linked to that visit's encounter). Sessions done are counted from the children, never stored.
-- expected_sessions: 1 = done in one visit (every existing row), N = N visits, NULL = as many as needed.
--
-- Rollback:
--   ALTER TABLE `treatment_items` DROP FOREIGN KEY `treatment_items_parent_fkey`;
--   DROP INDEX `treatment_items_parent` ON `treatment_items`;
--   ALTER TABLE `treatment_items` DROP COLUMN `parent_item_id`, DROP COLUMN `position`, DROP COLUMN `stage`,
--     DROP COLUMN `expected_sessions`, DROP COLUMN `optional`, DROP COLUMN `included_in_package`,
--     DROP COLUMN `agreed_unit_price`, DROP COLUMN `notes`, DROP COLUMN `completed_at`;

ALTER TABLE `treatment_items`
  ADD COLUMN `parent_item_id` CHAR(36) NULL,
  ADD COLUMN `position` SMALLINT NULL,
  ADD COLUMN `stage` VARCHAR(80) NULL,
  ADD COLUMN `expected_sessions` SMALLINT NULL DEFAULT 1,
  ADD COLUMN `optional` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `included_in_package` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `agreed_unit_price` DECIMAL(12, 2) NULL,
  ADD COLUMN `notes` TEXT NULL,
  ADD COLUMN `completed_at` DATETIME(3) NULL;

CREATE INDEX `treatment_items_parent` ON `treatment_items`(`parent_item_id`);
ALTER TABLE `treatment_items` ADD CONSTRAINT `treatment_items_parent_fkey` FOREIGN KEY (`parent_item_id`) REFERENCES `treatment_items`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Performed procedures get the date of the visit they were performed in.
UPDATE `treatment_items` ti JOIN `encounters` e ON e.id = ti.encounter_id SET ti.completed_at = e.occurred_at WHERE ti.status = 'done';
