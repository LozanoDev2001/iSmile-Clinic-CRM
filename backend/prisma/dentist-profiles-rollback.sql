-- Rollback for migration 20261201090000_dentist_profiles (run by hand, then delete that migration's row from _prisma_migrations).
-- Restore the previous code at the same time: it decides bookability from the DENTIST role again. No other table is touched.
ALTER TABLE `dentist_services` DROP FOREIGN KEY `dentist_services_service_fkey`;
ALTER TABLE `dentist_services` DROP FOREIGN KEY `dentist_services_profile_fkey`;
ALTER TABLE `dentist_profiles` DROP FOREIGN KEY `dentist_profiles_clinic_fkey`;
ALTER TABLE `dentist_profiles` DROP FOREIGN KEY `dentist_profiles_user_fkey`;
DROP TABLE `dentist_services`;
DROP TABLE `dentist_profiles`;
