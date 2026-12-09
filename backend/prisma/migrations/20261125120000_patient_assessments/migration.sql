-- Patient's initial assessment, its saved versions, and an emergency-contact landline.
CREATE TABLE `patient_assessments` (
    `id` CHAR(36) NOT NULL,
    `clinic_id` CHAR(36) NOT NULL,
    `patient_id` CHAR(36) NOT NULL,
    `status` VARCHAR(20) NOT NULL,
    `answers` JSON NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `created_by` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_by` CHAR(36) NULL,
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `completed_at` DATETIME(3) NULL,

    UNIQUE INDEX `patient_assessments_patient`(`patient_id`),
    INDEX `patient_assessments_clinic`(`clinic_id`),
    INDEX `patient_assessments_created_by`(`created_by`),
    INDEX `patient_assessments_updated_by`(`updated_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `patient_assessment_versions` (
    `id` CHAR(36) NOT NULL,
    `assessment_id` CHAR(36) NOT NULL,
    `version` INTEGER NOT NULL,
    `status` VARCHAR(20) NOT NULL,
    `snapshot` JSON NOT NULL,
    `saved_by` CHAR(36) NULL,
    `saved_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `patient_assessment_versions_once`(`assessment_id`, `version`),
    INDEX `patient_assessment_versions_saved_by`(`saved_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `patient_assessments` ADD CONSTRAINT `patient_assessments_clinic_fkey` FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `patient_assessments` ADD CONSTRAINT `patient_assessments_patient_fkey` FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `patient_assessments` ADD CONSTRAINT `patient_assessments_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `patient_assessments` ADD CONSTRAINT `patient_assessments_updated_by_fkey` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `patient_assessment_versions` ADD CONSTRAINT `patient_assessment_versions_assessment_fkey` FOREIGN KEY (`assessment_id`) REFERENCES `patient_assessments`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `patient_assessment_versions` ADD CONSTRAINT `patient_assessment_versions_saved_by_fkey` FOREIGN KEY (`saved_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE `patient_guardians` ADD COLUMN `landline` VARCHAR(40) NULL, ADD COLUMN `landline_na` BOOLEAN NOT NULL DEFAULT false;
