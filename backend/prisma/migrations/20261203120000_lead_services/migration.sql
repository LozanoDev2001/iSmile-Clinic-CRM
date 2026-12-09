-- Leads can want several treatments; leads.interested_service_id keeps the first so existing readers are unchanged.
-- Rollback: DROP TABLE `lead_services`; (leads.interested_service_id still holds each lead's first treatment).
CREATE TABLE `lead_services` (
    `lead_id` CHAR(36) NOT NULL,
    `service_id` CHAR(36) NOT NULL,
    `position` SMALLINT NOT NULL,

    INDEX `lead_services_service_id`(`service_id`),
    PRIMARY KEY (`lead_id`, `service_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `lead_services` ADD CONSTRAINT `lead_services_lead_fkey` FOREIGN KEY (`lead_id`) REFERENCES `leads`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE `lead_services` ADD CONSTRAINT `lead_services_service_fkey` FOREIGN KEY (`service_id`) REFERENCES `service_catalog`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Existing leads keep their one treatment.
INSERT INTO `lead_services` (`lead_id`, `service_id`, `position`)
SELECT `id`, `interested_service_id`, 0 FROM `leads` WHERE `interested_service_id` IS NOT NULL;
