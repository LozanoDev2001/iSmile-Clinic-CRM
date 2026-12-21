-- Reverts 20261218090000_contact_city_psgc. The city column was never changed, so no location text is lost.
-- Run against one database at a time, e.g. mysql -u ismile_app ismile_crm < backend/prisma/contact-city-psgc-rollback.sql
ALTER TABLE `contacts` DROP COLUMN `city_psgc`;
DELETE FROM `_prisma_migrations` WHERE `migration_name` = '20261218090000_contact_city_psgc';
