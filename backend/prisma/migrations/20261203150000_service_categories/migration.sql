-- Treatments can be filed under a clinic-defined category; existing ones stay uncategorized until staff choose.
-- Rollback: DROP INDEX `service_catalog_picker_idx` ON `service_catalog`; ALTER TABLE `service_catalog` DROP COLUMN `category_key`;
ALTER TABLE `service_catalog` ADD COLUMN `category_key` VARCHAR(40) NULL;
CREATE INDEX `service_catalog_picker_idx` ON `service_catalog`(`clinic_id`, `kind`, `active`, `category_key`, `name`);
