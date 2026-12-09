-- Attending dentist on a sales invoice; older invoices keep reading it from their visit.
ALTER TABLE `invoices` ADD COLUMN `dentist_id` CHAR(36) NULL;
CREATE INDEX `invoices_dentist_id` ON `invoices`(`dentist_id`);
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_dentist_fkey` FOREIGN KEY (`dentist_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
