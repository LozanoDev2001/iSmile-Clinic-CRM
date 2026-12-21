-- PSGC code of the contact's city or municipality; existing rows keep their city text unchanged.
ALTER TABLE `contacts` ADD COLUMN `city_psgc` CHAR(10) NULL AFTER `city`;

-- The 17 Metro Manila names the forms offered map one-to-one to PSGC codes; "Outside Metro Manila" stays without one.
UPDATE `contacts` SET `city_psgc` = CASE `city`
    WHEN 'Caloocan' THEN '1380100000'
    WHEN 'Las Piñas' THEN '1380200000'
    WHEN 'Makati' THEN '1380300000'
    WHEN 'Malabon' THEN '1380400000'
    WHEN 'Mandaluyong' THEN '1380500000'
    WHEN 'Manila' THEN '1380600000'
    WHEN 'Marikina' THEN '1380700000'
    WHEN 'Muntinlupa' THEN '1380800000'
    WHEN 'Navotas' THEN '1380900000'
    WHEN 'Parañaque' THEN '1381000000'
    WHEN 'Pasay' THEN '1381100000'
    WHEN 'Pasig' THEN '1381200000'
    WHEN 'Quezon City' THEN '1381300000'
    WHEN 'San Juan' THEN '1381400000'
    WHEN 'Taguig' THEN '1381500000'
    WHEN 'Valenzuela' THEN '1381600000'
    WHEN 'Pateros' THEN '1381701000'
  END
WHERE `city` IN ('Caloocan', 'Las Piñas', 'Makati', 'Malabon', 'Mandaluyong', 'Manila', 'Marikina', 'Muntinlupa', 'Navotas', 'Parañaque', 'Pasay', 'Pasig', 'Quezon City', 'San Juan', 'Taguig', 'Valenzuela', 'Pateros');
