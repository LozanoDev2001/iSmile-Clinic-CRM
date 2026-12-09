-- Appointments can book several services; appointments.service_id keeps the first.
CREATE TABLE `appointment_services` (
    `appointment_id` CHAR(36) NOT NULL,
    `service_id` CHAR(36) NOT NULL,
    `position` SMALLINT NOT NULL,

    INDEX `appointment_services_service_id`(`service_id`),
    PRIMARY KEY (`appointment_id`, `service_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `appointment_services` ADD CONSTRAINT `appointment_services_appointment_fkey` FOREIGN KEY (`appointment_id`) REFERENCES `appointments`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE `appointment_services` ADD CONSTRAINT `appointment_services_service_fkey` FOREIGN KEY (`service_id`) REFERENCES `service_catalog`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Existing bookings keep their one service.
INSERT INTO `appointment_services` (`appointment_id`, `service_id`, `position`)
SELECT `id`, `service_id`, 0 FROM `appointments` WHERE `service_id` IS NOT NULL;
