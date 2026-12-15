CREATE TABLE `erabiltzaileak` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `username` varchar(50) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `rol` varchar(20) DEFAULT 'langilea',
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `historikoa` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `taula` varchar(50) DEFAULT NULL,
  `ekintza` varchar(20) DEFAULT NULL,
  `erregistro_id` int(11) DEFAULT NULL,
  `datu_zaharrak` text DEFAULT NULL,
  `data` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `iruzkinak` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `erabiltzailea` varchar(50) NOT NULL,
  `mezua` text NOT NULL,
  `data` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `sentsore_datuak` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tenperatura` decimal(5,2) DEFAULT NULL,
  `hezetasuna` decimal(5,2) DEFAULT NULL,
  `data` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- TRIGGERRAK
DELIMITER ;;
CREATE TRIGGER tr_iruzkinak_update AFTER UPDATE ON iruzkinak
FOR EACH ROW BEGIN
    INSERT INTO historikoa (taula, ekintza, erregistro_id, datu_zaharrak)
    VALUES ('iruzkinak', 'UPDATE', OLD.id, CONCAT('User: ', OLD.erabiltzailea, ' | Msg: ', OLD.mezua));
END;;

CREATE TRIGGER tr_iruzkinak_delete AFTER DELETE ON iruzkinak
FOR EACH ROW BEGIN
    INSERT INTO historikoa (taula, ekintza, erregistro_id, datu_zaharrak)
    VALUES ('iruzkinak', 'DELETE', OLD.id, CONCAT('User: ', OLD.erabiltzailea, ' | Msg: ', OLD.mezua));
END;;
DELIMITER ;
DELIMITER ;;
CREATE FUNCTION `fn_batezbesteko_tenperatura`() RETURNS decimal(5,2)
    DETERMINISTIC
BEGIN
    DECLARE v_media DECIMAL(5,2);
    SELECT AVG(tenperatura) INTO v_media FROM sentsore_datuak;
    RETURN IFNULL(v_media, 0.00);
END ;;

CREATE FUNCTION `fn_iruzkin_kopurua`(p_user VARCHAR(50)) RETURNS int(11)
    DETERMINISTIC
BEGIN
    DECLARE v_kop INT;
    SELECT COUNT(*) INTO v_kop FROM iruzkinak WHERE erabiltzailea = p_user;
    RETURN v_kop;
END ;;

CREATE PROCEDURE `sp_ezabatu_iruzkina`(IN p_id INT)
BEGIN
    DELETE FROM iruzkinak WHERE id = p_id;
END ;;
CREATE PROCEDURE `sp_gehitu_iruzkina`(IN p_user VARCHAR(50), IN p_mezua TEXT)
BEGIN
    INSERT INTO iruzkinak (erabiltzailea, mezua) VALUES (p_user, p_mezua);
END ;;

CREATE PROCEDURE `sp_gorde_sentsorea`(IN p_temp DECIMAL(5,2), IN p_hum DECIMAL(5,2))
BEGIN
    INSERT INTO sentsore_datuak (tenperatura, hezetasuna) VALUES (p_temp, p_hum);
END ;;

CREATE PROCEDURE `sp_login`(IN p_user VARCHAR(50))
BEGIN
    SELECT id, username, password_hash, rol FROM erabiltzaileak WHERE username = p_user;
END ;;

CREATE PROCEDURE `sp_lortu_iruzkinak`()
BEGIN
    SELECT erabiltzailea, mezua, data FROM iruzkinak ORDER BY data DESC;
END ;;

CREATE PROCEDURE `sp_lortu_sentsorea`()
BEGIN
    SELECT tenperatura, hezetasuna, data FROM sentsore_datuak ORDER BY data DESC LIMIT 20;
END ;;
DELIMITER ;

-- IKUSPEGIAK
CREATE ALGORITHM=UNDEFINED SQL SECURITY DEFINER VIEW `v_erabiltzaileak` AS
  SELECT `erabiltzaileak`.`id` AS `id`, `erabiltzaileak`.`username` AS `username`, `erabiltzaileak`.`rol` AS `rol`
  FROM `erabiltzaileak`;

CREATE ALGORITHM=UNDEFINED SQL SECURITY DEFINER VIEW `v_historikoa` AS
  SELECT `historikoa`.`id` AS `id`, `historikoa`.`taula` AS `taula`, `historikoa`.`ekintza` AS `ekintza`,
         `historikoa`.`erregistro_id` AS `erregistro_id`, `historikoa`.`datu_zaharrak` AS `datu_zaharrak`,
         `historikoa`.`data` AS `data`
  FROM `historikoa` ORDER BY `historikoa`.`data` DESC;

CREATE ALGORITHM=UNDEFINED SQL SECURITY DEFINER VIEW `v_iruzkinak` AS
  SELECT `iruzkinak`.`id` AS `id`, `iruzkinak`.`erabiltzailea` AS `erabiltzailea`, `iruzkinak`.`mezua` AS `mezua`,
         `iruzkinak`.`data` AS `data`
  FROM `iruzkinak` ORDER BY `iruzkinak`.`data` DESC;

CREATE ALGORITHM=UNDEFINED SQL SECURITY DEFINER VIEW `v_sentsore_datuak` AS
  SELECT `sentsore_datuak`.`id` AS `id`, `sentsore_datuak`.`tenperatura` AS `tenperatura`,
         `sentsore_datuak`.`hezetasuna` AS `hezetasuna`, `sentsore_datuak`.`data` AS `data`
  FROM `sentsore_datuak` ORDER BY `sentsore_datuak`.`data` DESC;
