-- The Team & roles directory pages staff by clinic in name order, and the access log reads a clinic's events newest first.
-- Rollback: DROP INDEX `users_clinic_name_idx` ON `users`; DROP INDEX `audit_clinic_time_idx` ON `audit_logs`;
CREATE INDEX `users_clinic_name_idx` ON `users`(`clinic_id`, `full_name`);
CREATE INDEX `audit_clinic_time_idx` ON `audit_logs`(`clinic_id`, `occurred_at`);
