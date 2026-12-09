-- Staff profile photo: a small resized JPEG stored as a data URL.
ALTER TABLE `users` ADD COLUMN `photo` MEDIUMTEXT NULL;
