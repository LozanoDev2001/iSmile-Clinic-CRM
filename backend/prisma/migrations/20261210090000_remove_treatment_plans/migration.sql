-- Rolls back the Treatment Program / Treatment Plans feature: undoes migrations 20261207090000_service_treatment_settings,
-- 20261207120000_treatment_plan_lifecycle, 20261208090000_treatment_item_sessions and 20261209090000_treatment_item_hold.
-- The treatment_plans and treatment_items tables themselves predate the feature (requested services and procedures
-- recorded at checkout) and are kept; only the columns, indexes and keys the feature added are dropped.
--
-- Data:
--   * Visits recorded against a treatment plan (rows with an encounter) are kept as the visit's procedure record, in a
--     plan marked 'completed' like a checkout record. Sessions lose their link to the parent procedure.
--   * Everything else of a treatment plan (procedures never performed, multi-visit parents, the plans themselves when
--     nothing was performed) is deleted. Invoices, payments, encounters and audit logs are not touched.
--   * Requested services left 'in_progress' or 'on_hold' go back to 'planned'.
--
-- Rollback: restore the database backup taken before this migration, or re-run the ADD statements of the four
-- migrations above (data deleted here can only come back from the backup).

UPDATE `treatment_items` SET `parent_item_id` = NULL WHERE `parent_item_id` IS NOT NULL;

DELETE ti FROM `treatment_items` ti
  JOIN `treatment_plans` tp ON tp.id = ti.plan_id
  WHERE tp.origin = 'treatment' AND ti.encounter_id IS NULL;

UPDATE `treatment_plans` tp SET tp.status = 'completed'
  WHERE tp.origin = 'treatment' AND EXISTS (SELECT 1 FROM `treatment_items` ti WHERE ti.plan_id = tp.id);

DELETE tp FROM `treatment_plans` tp
  WHERE tp.origin = 'treatment' AND NOT EXISTS (SELECT 1 FROM `treatment_items` ti WHERE ti.plan_id = tp.id);

UPDATE `treatment_items` SET `status` = 'planned' WHERE `status` IN ('in_progress', 'on_hold') AND `encounter_id` IS NULL;

ALTER TABLE `treatment_items` DROP FOREIGN KEY `treatment_items_parent_fkey`;
DROP INDEX `treatment_items_session_visit` ON `treatment_items`;
DROP INDEX `treatment_items_parent` ON `treatment_items`;
ALTER TABLE `treatment_items`
  DROP COLUMN `status_reason`,
  DROP COLUMN `parent_item_id`,
  DROP COLUMN `position`,
  DROP COLUMN `stage`,
  DROP COLUMN `expected_sessions`,
  DROP COLUMN `optional`,
  DROP COLUMN `included_in_package`,
  DROP COLUMN `agreed_unit_price`,
  DROP COLUMN `notes`,
  DROP COLUMN `completed_at`;

ALTER TABLE `treatment_plans` DROP FOREIGN KEY `treatment_plans_primary_service_fkey`;
ALTER TABLE `treatment_plans` DROP FOREIGN KEY `treatment_plans_created_by_fkey`;
-- MySQL dropped the implicit `patient_id` index when (patient_id, status) was added; the patient FK needs it back first.
CREATE INDEX IF NOT EXISTS `patient_id` ON `treatment_plans`(`patient_id`);
DROP INDEX `treatment_plans_patient_status` ON `treatment_plans`;
DROP INDEX `treatment_plans_primary_service` ON `treatment_plans`;
DROP INDEX `treatment_plans_created_by` ON `treatment_plans`;
ALTER TABLE `treatment_plans`
  DROP COLUMN `origin`,
  DROP COLUMN `name`,
  DROP COLUMN `primary_service_id`,
  DROP COLUMN `treatment_type`,
  DROP COLUMN `pricing_model`,
  DROP COLUMN `completion_policy`,
  DROP COLUMN `agreed_price`,
  DROP COLUMN `accepted_at`,
  DROP COLUMN `started_at`,
  DROP COLUMN `completed_at`,
  DROP COLUMN `estimated_end_on`,
  DROP COLUMN `completion_notes`,
  DROP COLUMN `status_reason`,
  DROP COLUMN `created_by`;

ALTER TABLE `service_catalog`
  DROP COLUMN `treatment_type`,
  DROP COLUMN `pricing_model`,
  DROP COLUMN `completion_policy`,
  DROP COLUMN `expected_sessions`,
  DROP COLUMN `estimated_duration`,
  DROP COLUMN `estimated_duration_unit`;
