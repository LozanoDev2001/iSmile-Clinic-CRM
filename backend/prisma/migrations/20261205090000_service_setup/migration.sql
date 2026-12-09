-- Services & prices: description, per-item VAT class and a booking switch; per-dentist price/duration overrides; dentist designation and training.
-- All columns are additive with defaults that keep today's behaviour (every item VAT-able and bookable, no overrides).
-- Rollback:
--   ALTER TABLE `service_catalog` DROP COLUMN `description`, DROP COLUMN `tax_class`, DROP COLUMN `bookable`;
--   ALTER TABLE `dentist_services` DROP COLUMN `price_override`, DROP COLUMN `duration_override`;
--   ALTER TABLE `dentist_profiles` DROP COLUMN `designation`, DROP COLUMN `qualifications`;
ALTER TABLE `service_catalog`
  ADD COLUMN `description` TEXT NULL,
  ADD COLUMN `tax_class` VARCHAR(12) NOT NULL DEFAULT 'vatable',
  ADD COLUMN `bookable` BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE `dentist_services`
  ADD COLUMN `price_override` DECIMAL(12, 2) NULL,
  ADD COLUMN `duration_override` INTEGER NULL;

ALTER TABLE `dentist_profiles`
  ADD COLUMN `designation` VARCHAR(80) NULL,
  ADD COLUMN `qualifications` TEXT NULL;
