-- Position from the clinic's list, post-nominal credentials and memberships for a dentist's public profile; all optional.
ALTER TABLE `dentist_profiles`
    ADD COLUMN `position` VARCHAR(40) NULL AFTER `qualifications`,
    ADD COLUMN `credentials` VARCHAR(120) NULL AFTER `position`,
    ADD COLUMN `affiliations` TEXT NULL AFTER `credentials`;
