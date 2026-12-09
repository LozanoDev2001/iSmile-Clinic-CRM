-- Clinical provider profiles: being bookable moves from the DENTIST role to a profile, so owners and managers can practise too.
CREATE TABLE `dentist_profiles` (
    `user_id` CHAR(36) NOT NULL,
    `clinic_id` CHAR(36) NOT NULL,
    `bookable` BOOLEAN NOT NULL DEFAULT true,
    `primary_specialty` VARCHAR(40) NULL,
    `practice_areas` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `dentist_profiles_clinic_bookable`(`clinic_id`, `bookable`),
    PRIMARY KEY (`user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `dentist_services` (
    `user_id` CHAR(36) NOT NULL,
    `service_id` CHAR(36) NOT NULL,

    INDEX `dentist_services_service_id`(`service_id`),
    PRIMARY KEY (`user_id`, `service_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `dentist_profiles` ADD CONSTRAINT `dentist_profiles_user_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `dentist_profiles` ADD CONSTRAINT `dentist_profiles_clinic_fkey` FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `dentist_services` ADD CONSTRAINT `dentist_services_profile_fkey` FOREIGN KEY (`user_id`) REFERENCES `dentist_profiles`(`user_id`) ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE `dentist_services` ADD CONSTRAINT `dentist_services_service_fkey` FOREIGN KEY (`service_id`) REFERENCES `service_catalog`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Everyone who holds the DENTIST role today stays bookable, so booking behaves exactly as before.
INSERT INTO `dentist_profiles` (`user_id`, `clinic_id`, `bookable`, `practice_areas`)
SELECT DISTINCT u.`id`, u.`clinic_id`, true, '[]'
FROM `users` u
JOIN `user_roles` ur ON ur.`user_id` = u.`id`
JOIN `roles` r ON r.`id` = ur.`role_id`
WHERE r.`code` = 'DENTIST';
