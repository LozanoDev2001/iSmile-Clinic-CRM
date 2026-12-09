-- Individual working hours: a weekly schedule on the provider profile (NULL keeps clinic hours) and date-specific overrides.
ALTER TABLE `dentist_profiles` ADD COLUMN `weekly_hours` JSON NULL;

CREATE TABLE `dentist_schedule_overrides` (
    `id` CHAR(36) NOT NULL,
    `clinic_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `date` DATE NOT NULL,
    `intervals` JSON NOT NULL,
    `note` VARCHAR(255) NULL,
    `updated_by` CHAR(36) NOT NULL,
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `dentist_schedule_overrides_user_date`(`user_id`, `date`),
    INDEX `dentist_schedule_overrides_updated_by`(`updated_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `dentist_schedule_overrides` ADD CONSTRAINT `dentist_schedule_overrides_profile_fkey` FOREIGN KEY (`user_id`) REFERENCES `dentist_profiles`(`user_id`) ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE `dentist_schedule_overrides` ADD CONSTRAINT `dentist_schedule_overrides_updated_by_fkey` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
