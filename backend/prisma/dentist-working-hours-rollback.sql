-- Rollback for migration 20261201120000_dentist_working_hours (run by hand, then delete that migration's row from _prisma_migrations).
-- Restore the previous code at the same time; availability falls back to clinic opening hours for everyone.
ALTER TABLE `dentist_schedule_overrides` DROP FOREIGN KEY `dentist_schedule_overrides_updated_by_fkey`;
ALTER TABLE `dentist_schedule_overrides` DROP FOREIGN KEY `dentist_schedule_overrides_profile_fkey`;
DROP TABLE `dentist_schedule_overrides`;
ALTER TABLE `dentist_profiles` DROP COLUMN `weekly_hours`;
