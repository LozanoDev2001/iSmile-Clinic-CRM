-- Children (0 to 18) answer a different Initial Assessment; existing assessments are the adult form. Additive.
--
-- Rollback:
--   ALTER TABLE `patient_assessments` DROP COLUMN `form`;
--   ALTER TABLE `lead_assessments` DROP COLUMN `form`;

ALTER TABLE `patient_assessments` ADD COLUMN `form` VARCHAR(10) NOT NULL DEFAULT 'adult';
ALTER TABLE `lead_assessments` ADD COLUMN `form` VARCHAR(10) NOT NULL DEFAULT 'adult';
