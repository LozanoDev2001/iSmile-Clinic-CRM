-- City of residence, picked from a list, for the Analytics catchment chart; existing contacts stay unknown.
ALTER TABLE `contacts` ADD COLUMN `city` VARCHAR(60) NULL;
