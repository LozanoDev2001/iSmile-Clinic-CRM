-- Initial assessments sent by new patients with a website booking, held on the lead until it becomes a patient. Additive.
--
-- Rollback:
--   DROP TABLE `lead_assessments`;

CREATE TABLE `lead_assessments` (
  `id` CHAR(36) NOT NULL,
  `clinic_id` CHAR(36) NOT NULL,
  `lead_id` CHAR(36) NOT NULL,
  `answers` JSON NOT NULL,
  `submitted_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `lead_assessments_lead`(`lead_id`),
  INDEX `lead_assessments_clinic`(`clinic_id`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `lead_assessments` ADD CONSTRAINT `lead_assessments_clinic_fkey` FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `lead_assessments` ADD CONSTRAINT `lead_assessments_lead_fkey` FOREIGN KEY (`lead_id`) REFERENCES `leads`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;
