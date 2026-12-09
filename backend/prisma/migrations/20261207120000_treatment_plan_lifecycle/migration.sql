-- Treatment plans become the patient's treatment, with a lifecycle (Phase 2 of TREATMENT_PLANS_UPGRADE_PLAN.md).
-- Additive. `origin` keeps today's two meanings apart from the new one:
--   'request'   = services requested at registration or from the Dental care team (status 'active'),
--   'visit'     = procedures recorded at checkout (status 'completed'),
--   'treatment' = a treatment plan with the new lifecycle (proposed … completed / discontinued / cancelled).
-- Existing rows are classified by their status; nothing else is changed.
--
-- Rollback:
--   ALTER TABLE `treatment_plans` DROP FOREIGN KEY `treatment_plans_primary_service_fkey`, DROP FOREIGN KEY `treatment_plans_created_by_fkey`;
--   DROP INDEX `treatment_plans_patient_status` ON `treatment_plans`;
--   ALTER TABLE `treatment_plans` DROP COLUMN `origin`, DROP COLUMN `name`, DROP COLUMN `primary_service_id`, DROP COLUMN `treatment_type`,
--     DROP COLUMN `pricing_model`, DROP COLUMN `completion_policy`, DROP COLUMN `agreed_price`, DROP COLUMN `accepted_at`,
--     DROP COLUMN `started_at`, DROP COLUMN `completed_at`, DROP COLUMN `estimated_end_on`, DROP COLUMN `completion_notes`,
--     DROP COLUMN `status_reason`, DROP COLUMN `created_by`;

ALTER TABLE `treatment_plans`
  ADD COLUMN `origin` VARCHAR(12) NOT NULL DEFAULT 'visit',
  ADD COLUMN `name` VARCHAR(160) NULL,
  ADD COLUMN `primary_service_id` CHAR(36) NULL,
  ADD COLUMN `treatment_type` VARCHAR(20) NULL,
  ADD COLUMN `pricing_model` VARCHAR(20) NULL,
  ADD COLUMN `completion_policy` VARCHAR(20) NULL,
  ADD COLUMN `agreed_price` DECIMAL(12, 2) NULL,
  ADD COLUMN `accepted_at` DATETIME(3) NULL,
  ADD COLUMN `started_at` DATETIME(3) NULL,
  ADD COLUMN `completed_at` DATETIME(3) NULL,
  ADD COLUMN `estimated_end_on` DATE NULL,
  ADD COLUMN `completion_notes` TEXT NULL,
  ADD COLUMN `status_reason` VARCHAR(255) NULL,
  ADD COLUMN `created_by` CHAR(36) NULL;

CREATE INDEX `treatment_plans_patient_status` ON `treatment_plans`(`patient_id`, `status`);
CREATE INDEX `treatment_plans_primary_service` ON `treatment_plans`(`primary_service_id`);
CREATE INDEX `treatment_plans_created_by` ON `treatment_plans`(`created_by`);
ALTER TABLE `treatment_plans` ADD CONSTRAINT `treatment_plans_primary_service_fkey` FOREIGN KEY (`primary_service_id`) REFERENCES `service_catalog`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `treatment_plans` ADD CONSTRAINT `treatment_plans_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Requested services keep their meaning; checkout records keep the default 'visit'.
UPDATE `treatment_plans` SET `origin` = 'request' WHERE `status` <> 'completed';
