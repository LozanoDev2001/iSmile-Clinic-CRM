-- Role the actor held when the event happened; older rows stay NULL.
ALTER TABLE `audit_logs` ADD COLUMN `actor_role` VARCHAR(40) NULL AFTER `actor_id`;

-- Activity history filtered by user, newest first.
CREATE INDEX `audit_clinic_actor_time_idx` ON `audit_logs`(`clinic_id`, `actor_id`, `occurred_at`);
