-- The dental services a patient is coming in for; they decide which dentists can be their attending dentist.
-- Additive only. Rollback: DROP TABLE `patient_services`;
CREATE TABLE `patient_services` (
  `patient_id` CHAR(36) NOT NULL,
  `service_id` CHAR(36) NOT NULL,
  `position` SMALLINT NOT NULL,
  INDEX `patient_services_service_id`(`service_id`),
  PRIMARY KEY (`patient_id`, `service_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `patient_services` ADD CONSTRAINT `patient_services_patient_fkey` FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE `patient_services` ADD CONSTRAINT `patient_services_service_fkey` FOREIGN KEY (`service_id`) REFERENCES `service_catalog`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
