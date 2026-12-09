-- Dental chart: per-tooth clinical findings, plus an optional tooth on clinical files.
CREATE TABLE `tooth_findings` (
    `id` CHAR(36) NOT NULL,
    `clinic_id` CHAR(36) NOT NULL,
    `patient_id` CHAR(36) NOT NULL,
    `tooth` VARCHAR(2) NOT NULL,
    `surfaces` VARCHAR(60) NULL,
    `condition` VARCHAR(20) NOT NULL,
    `status` VARCHAR(20) NOT NULL,
    `diagnosis` TEXT NULL,
    `notes` TEXT NULL,
    `recorded_by` CHAR(36) NULL,
    `recorded_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `ended_at` DATETIME(3) NULL,
    `ended_by` CHAR(36) NULL,
    `end_reason` VARCHAR(20) NULL,

    INDEX `tooth_findings_patient_tooth`(`patient_id`, `tooth`),
    INDEX `tooth_findings_clinic`(`clinic_id`),
    INDEX `tooth_findings_recorded_by`(`recorded_by`),
    INDEX `tooth_findings_ended_by`(`ended_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `tooth_findings` ADD CONSTRAINT `tooth_findings_clinic_fkey` FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `tooth_findings` ADD CONSTRAINT `tooth_findings_patient_fkey` FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `tooth_findings` ADD CONSTRAINT `tooth_findings_recorded_by_fkey` FOREIGN KEY (`recorded_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `tooth_findings` ADD CONSTRAINT `tooth_findings_ended_by_fkey` FOREIGN KEY (`ended_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE `clinical_files` ADD COLUMN `tooth` VARCHAR(2) NULL;
CREATE INDEX `clinical_files_patient_tooth` ON `clinical_files`(`patient_id`, `tooth`);
