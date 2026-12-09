-- Dashboard, report and revenue queries filter invoices by clinic and issue date; without this they scan every clinic invoice.
-- Rollback: DROP INDEX `invoices_clinic_issued_idx` ON `invoices`;
CREATE INDEX `invoices_clinic_issued_idx` ON `invoices`(`clinic_id`, `issued_at`);
