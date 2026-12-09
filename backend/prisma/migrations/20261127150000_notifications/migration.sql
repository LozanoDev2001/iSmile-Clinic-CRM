-- In-app and email notifications: one row per recipient, plus per-category preferences.
-- Additive only: two new tables and one unique index on users(id, clinic_id) so the
-- recipient foreign key can require the recipient to belong to the notification's clinic.

-- CreateTable
CREATE TABLE `notifications` (
    `id` CHAR(36) NOT NULL,
    `clinic_id` CHAR(36) NOT NULL,
    `recipient_id` CHAR(36) NOT NULL,
    `actor_id` CHAR(36) NULL,
    `type` VARCHAR(60) NOT NULL,
    `category` VARCHAR(20) NOT NULL,
    `priority` VARCHAR(10) NOT NULL DEFAULT 'normal',
    `title` VARCHAR(200) NOT NULL,
    `body` VARCHAR(500) NULL,
    `entity_type` VARCHAR(40) NULL,
    `entity_id` CHAR(36) NULL,
    `link` VARCHAR(300) NULL,
    `required_permission` VARCHAR(60) NULL,
    `assignee_bound` BOOLEAN NOT NULL DEFAULT false,
    `dedupe_key` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `read_at` DATETIME(3) NULL,
    `archived_at` DATETIME(3) NULL,
    `expires_at` DATETIME(3) NULL,
    `email_status` VARCHAR(12) NOT NULL DEFAULT 'none',
    `email_attempts` INTEGER NOT NULL DEFAULT 0,
    `email_next_at` DATETIME(3) NULL,
    `email_claimed_at` DATETIME(3) NULL,
    `email_error` VARCHAR(255) NULL,

    INDEX `notifications_inbox_idx`(`recipient_id`, `archived_at`, `read_at`, `created_at`),
    INDEX `notifications_recipient_clinic`(`recipient_id`, `clinic_id`),
    INDEX `notifications_email_idx`(`email_status`, `email_next_at`),
    INDEX `notifications_entity_idx`(`entity_type`, `entity_id`),
    INDEX `notifications_clinic_created`(`clinic_id`, `created_at`),
    INDEX `notifications_actor`(`actor_id`),
    UNIQUE INDEX `notifications_recipient_dedupe`(`recipient_id`, `dedupe_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notification_preferences` (
    `user_id` CHAR(36) NOT NULL,
    `category` VARCHAR(20) NOT NULL,
    `in_app` BOOLEAN NOT NULL DEFAULT true,
    `email` BOOLEAN NOT NULL DEFAULT false,
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`user_id`, `category`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `users_id_clinic` ON `users`(`id`, `clinic_id`);

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_clinic_fkey` FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_recipient_fkey` FOREIGN KEY (`recipient_id`, `clinic_id`) REFERENCES `users`(`id`, `clinic_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_actor_fkey` FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `notification_preferences` ADD CONSTRAINT `notification_preferences_user_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
