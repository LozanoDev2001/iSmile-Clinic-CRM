-- Treating dentists live on treatment items: each planned item may name the dentist responsible for it.
-- Existing items (all completed visits) keep a NULL treating dentist; their history stays on the encounter.
-- Requested services at registration become planned treatment items, so the short-lived patient_services
-- table (added the same week, never released, empty) is removed to keep one source of truth.
-- Rollback:
--   ALTER TABLE `treatment_items` DROP FOREIGN KEY `treatment_items_dentist_fkey`, DROP FOREIGN KEY `treatment_items_assigned_by_fkey`;
--   ALTER TABLE `treatment_items` DROP INDEX `treatment_items_dentist_status`, DROP INDEX `treatment_items_assigned_by`, DROP COLUMN `dentist_id`, DROP COLUMN `assigned_at`, DROP COLUMN `assigned_by`;
--   (re-create patient_services from migration 20261206090000 if needed)
ALTER TABLE `treatment_items`
  ADD COLUMN `dentist_id` CHAR(36) NULL,
  ADD COLUMN `assigned_at` DATETIME(3) NULL,
  ADD COLUMN `assigned_by` CHAR(36) NULL;

CREATE INDEX `treatment_items_dentist_status` ON `treatment_items`(`dentist_id`, `status`);
CREATE INDEX `treatment_items_assigned_by` ON `treatment_items`(`assigned_by`);

ALTER TABLE `treatment_items` ADD CONSTRAINT `treatment_items_dentist_fkey` FOREIGN KEY (`dentist_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `treatment_items` ADD CONSTRAINT `treatment_items_assigned_by_fkey` FOREIGN KEY (`assigned_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

DROP TABLE `patient_services`;
