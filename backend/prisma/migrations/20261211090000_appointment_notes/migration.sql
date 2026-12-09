-- Notes recorded with appointment status changes, e.g. the procedure done in the chair. Additive.
--
-- Rollback:
--   DROP TABLE `appointment_notes`;

CREATE TABLE `appointment_notes` (
  `id` CHAR(36) NOT NULL,
  `appointment_id` CHAR(36) NOT NULL,
  `author_id` CHAR(36) NOT NULL,
  `status` VARCHAR(255) NOT NULL,
  `body` TEXT NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `appointment_notes_appointment_idx`(`appointment_id`, `created_at`),
  INDEX `appointment_notes_author_id`(`author_id`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `appointment_notes` ADD CONSTRAINT `appointment_notes_appointment_fkey` FOREIGN KEY (`appointment_id`) REFERENCES `appointments`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE `appointment_notes` ADD CONSTRAINT `appointment_notes_author_fkey` FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
