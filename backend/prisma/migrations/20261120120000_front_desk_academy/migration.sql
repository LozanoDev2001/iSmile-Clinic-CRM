-- Front Desk Academy: each staff member's answers to the daily drill.
CREATE TABLE `academy_answers` (
    `id` CHAR(36) NOT NULL,
    `clinic_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `day` DATE NOT NULL,
    `question_id` VARCHAR(40) NOT NULL,
    `choice` TINYINT NOT NULL,
    `correct` BOOLEAN NOT NULL,
    `answered_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `academy_answers_once`(`user_id`, `day`, `question_id`),
    INDEX `academy_answers_clinic`(`clinic_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `academy_answers` ADD CONSTRAINT `academy_answers_clinic_fkey` FOREIGN KEY (`clinic_id`) REFERENCES `clinics`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `academy_answers` ADD CONSTRAINT `academy_answers_user_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
