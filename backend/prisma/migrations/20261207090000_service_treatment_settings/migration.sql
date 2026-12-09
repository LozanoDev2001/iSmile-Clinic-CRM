-- How a dental service is delivered and priced, used as defaults when a patient's treatment plan is created.
-- Additive: every existing service becomes single-session, fixed-price, complete when its procedures are done,
-- which is how they behave today. Medicines and products keep the defaults but never use them.
--
-- Rollback:
--   ALTER TABLE `service_catalog`
--     DROP COLUMN `treatment_type`, DROP COLUMN `pricing_model`, DROP COLUMN `completion_policy`,
--     DROP COLUMN `expected_sessions`, DROP COLUMN `estimated_duration`, DROP COLUMN `estimated_duration_unit`;

ALTER TABLE `service_catalog`
  ADD COLUMN `treatment_type` VARCHAR(20) NOT NULL DEFAULT 'single_session',
  ADD COLUMN `pricing_model` VARCHAR(20) NOT NULL DEFAULT 'fixed',
  ADD COLUMN `completion_policy` VARCHAR(20) NOT NULL DEFAULT 'all_procedures',
  ADD COLUMN `expected_sessions` SMALLINT NULL,
  ADD COLUMN `estimated_duration` SMALLINT NULL,
  ADD COLUMN `estimated_duration_unit` VARCHAR(10) NULL;
