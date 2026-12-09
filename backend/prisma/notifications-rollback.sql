-- Rollback for migration 20261127150000_notifications (run by hand, then delete that
-- migration's row from _prisma_migrations). Removes only what the migration added;
-- audit_logs and every other table are untouched.
ALTER TABLE `notification_preferences` DROP FOREIGN KEY `notification_preferences_user_fkey`;
ALTER TABLE `notifications` DROP FOREIGN KEY `notifications_actor_fkey`;
ALTER TABLE `notifications` DROP FOREIGN KEY `notifications_recipient_fkey`;
ALTER TABLE `notifications` DROP FOREIGN KEY `notifications_clinic_fkey`;
DROP TABLE `notification_preferences`;
DROP TABLE `notifications`;
DROP INDEX `users_id_clinic` ON `users`;
