# 01 · DBKSA — Datu-baseen kudeaketa-sistemak

**Arduraduna:** Alex Marquez · **Zerbitzaria:** `db01` (UbuntuServerErronka) · **IPa:** 192.168.10.3

| Osagaia | Bertsioa |
|---|---|
| Sistema eragilea | Ubuntu Server 20.04.6 LTS |
| MariaDB | 10.3.39 (`mysql Ver 15.1 Distrib 10.3.39-MariaDB`) |
| MongoDB | 7.0.48 |

[⬅ Hasierara itzuli](../)

---

## Aurkibidea

1. [Sarrera eta helburuak](#1-sarrera-eta-helburuak)
2. [Arkitektura](#2-arkitektura)
3. [Zerbitzariaren konfigurazioa](#3-zerbitzariaren-konfigurazioa)
4. [Datu-baseak](#4-datu-baseak)
5. [biohealth_db: taulak](#5-biohealth_db-taulak)
6. [Ikuspegiak (VIEW)](#6-ikuspegiak-view)
7. [Funtzioak (FUNCTION)](#7-funtzioak-function)
8. [Prozedurak (PROCEDURE)](#8-prozedurak-procedure)
9. [Triggerrak eta auditoria](#9-triggerrak-eta-auditoria)
10. [Erabiltzaileak, rolak eta baimenak](#10-erabiltzaileak-rolak-eta-baimenak)
11. [Aplikazioarekiko integrazioa](#11-aplikazioarekiko-integrazioa)
12. [MongoDB: sentsoreen datuak](#12-mongodb-sentsoreen-datuak)
13. [Egiaztapenak eta probak](#13-egiaztapenak-eta-probak)
14. [Mantentze-lanak](#14-mantentze-lanak)
15. [Hobekuntzak eta ondorioak](#15-hobekuntzak-eta-ondorioak)
16. [Eranskina: SQL script osoa](#16-eranskina-sql-script-osoa)

---

## 1. Sarrera eta helburuak

BioHealth-en datu guztiak zerbitzari dedikatu batean zentralizatzen dira (`db01`). Helburuak hauek dira:

- **Datuen zentralizazioa:** intranetak, WordPress-ek eta GLPIk datu-zerbitzari bera erabiltzen dute.
- **Segurtasuna diseinutik:** web aplikazioak **ez du inoiz taula batera zuzenean idazten**. Dena **prozedura gordeen**, **funtzioen** eta **ikuspegien** bidez egiten da.
- **Pribilegio minimoa:** erabiltzaile bakoitzak bere lanerako behar dituen baimenak bakarrik ditu, **rolen** bidez emanda.
- **Trazabilitatea:** iruzkinen aldaketak eta ezabaketak automatikoki erregistratzen dira **triggerren** bidez.
- **Datu motaren araberako motorra:** datu erlazionalak MariaDBn, eta sentsoreen datu-jario malgua MongoDBn.

## 2. Arkitektura

```text
                     ┌──────────────────────────────────────────┐
                     │          db01 · 192.168.10.3             │
                     │                                          │
 intranet (10.4) ───►│  MariaDB :3306                            │
  intra_user         │   ├─ biohealth_db   (intraneta)          │
  admin_bio          │   ├─ wordpress      (WordPress)          │
  auditor_bio        │   ├─ glpi           (GLPI)               │
  dba_bio            │   ├─ pazienteak, telekontsultak_db       │
                     │                                          │
 PC + Arduino ──────►│  MongoDB :27017                           │
  (WireGuard)        │   └─ biohealth_nosql.lecturas_sensores   │
 intranet (10.4) ───►│                                          │
                     └──────────────────────────────────────────┘
```

| Bezeroa | Motorra | Erabiltzailea | Zertarako |
|---|---|---|---|
| Intranetaren plugina (PHP/PDO) | MariaDB | `intra_user` | Login, iruzkinak (prozedurak + ikuspegiak) |
| WordPress / babeskopiak | MariaDB | `admin_bio` | `wordpress` datu-basea, `mysqldump` |
| GLPI | MariaDB | (GLPIren erabiltzailea) | `glpi` datu-basea |
| Auditorea | MariaDB | `auditor_bio` | Ikuspegiak irakurri bakarrik |
| DBA | MariaDB | `dba_bio` | `biohealth_db`-ren administrazioa |
| Python scripta (sentsoreak) | MongoDB | — | Irakurketak txertatu |
| Intranetaren plugina | MongoDB | — | Irakurketak eta batez bestekoak kontsultatu |

## 3. Zerbitzariaren konfigurazioa

### 3.1 Instalazioa

```bash
sudo apt update
sudo apt install mariadb-server mariadb-client
sudo mysql_secure_installation          # root pasahitza, anonimoak kendu, test DB kendu
sudo systemctl enable --now mariadb
```

### 3.2 MariaDB: `/etc/mysql/mariadb.conf.d/50-server.cnf`

Sare lokaletik konexioak onartzeko, `bind-address` aldatu da eta karaktere-multzoa `utf8mb4` da (euskarazko eta gaztelaniazko karaktere guztiak eta emojiak gordetzeko).

```ini
[server]
[mysqld]
user                    = mysql
pid-file                = /run/mysqld/mysqld.pid
socket                  = /run/mysqld/mysqld.sock
basedir                 = /usr
datadir                 = /var/lib/mysql
tmpdir                  = /tmp
lc-messages-dir         = /usr/share/mysql
bind-address            = 0.0.0.0
query_cache_size        = 16M
log_error = /var/log/mysql/error.log
expire_logs_days        = 10
character-set-server  = utf8mb4
collation-server      = utf8mb4_general_ci
[embedded]
[mariadb]
[mariadb-10.3]
```

| Parametroa | Balioa | Zergatik |
|---|---|---|
| `bind-address` | `0.0.0.0` | Intranetak (10.4) konektatu ahal izateko. Sarbidea erabiltzaileen host-aren bidez mugatzen da (10. atala) |
| `character-set-server` | `utf8mb4` | Unicode osoa |
| `log_error` | `/var/log/mysql/error.log` | Erroreen erregistroa |
| `expire_logs_days` | `10` | Log zaharrak automatikoki ezabatu |
| `query_cache_size` | `16M` | Kontsulta errepikatuen cachea |

```bash
sudo systemctl restart mariadb
ss -tlnp | grep 3306
# LISTEN 0 80  0.0.0.0:3306  0.0.0.0:*  users:(("mysqld",pid=879,fd=19))
```

![MariaDB 3306 atakan entzuten, `bind-address = 0.0.0.0`](irudiak/image27.png)
*MariaDB 3306 atakan entzuten, `bind-address = 0.0.0.0`*

### 3.3 MongoDB: `/etc/mongod.conf`

```yaml
storage:
  dbPath: /var/lib/mongodb
systemLog:
  destination: file
  logAppend: true
  path: /var/log/mongodb/mongod.log
net:
  port: 27017
  bindIp: 0.0.0.0
processManagement:
  timeZoneInfo: /usr/share/zoneinfo
```

```bash
sudo systemctl enable --now mongod
ss -tlnp | grep 27017
# LISTEN 0 4096 0.0.0.0:27017 0.0.0.0:*  users:(("mongod",pid=726,fd=14))
```

> `bindIp: 0.0.0.0` beharrezkoa da Python scriptak (WireGuard bidez) eta intranetak konektatu ahal izateko. Ikus 15. atala segurtasun-hobekuntzetarako.

![`mongod` zerbitzua martxan, 27017 ataka eta `bindIp`](irudiak/image2.png)
*`mongod` zerbitzua martxan, 27017 ataka eta `bindIp`*

## 4. Datu-baseak

```text
MariaDB [(none)]> SHOW DATABASES;
biohealth_db        ← intranetaren datu-base nagusia (dokumentu honen gaia)
glpi                ← GLPI laguntza-zerbitzua
information_schema
mysql
pazienteak
performance_schema
telekontsultak_db
wordpress           ← intranetaren WordPress-a (192.168.10.4)
```

```sql
CREATE DATABASE biohealth_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE biohealth_db;
```

## 5. biohealth_db: taulak

Lau taula daude. Guztiak **InnoDB** motorrarekin (transakzioak eta osotasun-murrizketak) eta `utf8mb4_unicode_ci` kolazioarekin.

### 5.1 `erabiltzaileak` — tokiko erabiltzaileak

LDAP (Active Directory) erabilgarri ez dagoenean intranetera sartzeko erabiltzen den ordezko erabiltzaile-taula.

```sql
CREATE TABLE `erabiltzaileak` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `username` varchar(50) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `rol` varchar(20) DEFAULT 'langilea',
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

| Eremua | Mota | Azalpena |
|---|---|---|
| `id` | INT, AUTO_INCREMENT, PK | Identifikatzailea |
| `username` | VARCHAR(50), UNIQUE | Erabiltzaile-izena (ezin da errepikatu) |
| `password_hash` | VARCHAR(255) | Pasahitzaren **bcrypt hash-a** (PHPren `password_hash()`); inoiz ez testu laua |
| `rol` | VARCHAR(20), lehenetsia `langilea` | Aplikazioko rola (`admin`, `langilea`…) |

Erabiltzaile bat sortzeko, hash-a PHPrekin sortzen da eta gero txertatzen da:

```bash
php -r "echo password_hash('PASAHITZA', PASSWORD_DEFAULT), PHP_EOL;"
# $2y$10$...........................................
```

```sql
INSERT INTO erabiltzaileak (username, password_hash, rol)
VALUES ('admin', '$2y$10$...', 'admin');
```

![`DESCRIBE erabiltzaileak`](irudiak/image11.png)
*`DESCRIBE erabiltzaileak`*

### 5.2 `iruzkinak` — langileen iruzkinak

```sql
CREATE TABLE `iruzkinak` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `erabiltzailea` varchar(50) NOT NULL,
  `mezua` text NOT NULL,
  `data` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

- `erabiltzailea`: iruzkina idatzi duenaren izena (intranetaren saioko `$_SESSION['bh_user']`).
- `data`: automatikoki betetzen da (`current_timestamp()`).

![`DESCRIBE iruzkinak`](irudiak/image20.png)
*`DESCRIBE iruzkinak`*

### 5.3 `sentsore_datuak` — irakurketa erlazionalak

```sql
CREATE TABLE `sentsore_datuak` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tenperatura` decimal(5,2) DEFAULT NULL,
  `hezetasuna` decimal(5,2) DEFAULT NULL,
  `data` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

`DECIMAL(5,2)` mota erabiltzen da (adib. `24.50`), `FLOAT`-ek dituen biribiltze-akatsak saihesteko.

![`DESCRIBE sentsore_datuak`](irudiak/image16.png)
*`DESCRIBE sentsore_datuak`*

### 5.4 `historikoa` — auditoria

```sql
CREATE TABLE `historikoa` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `taula` varchar(50) DEFAULT NULL,
  `ekintza` varchar(20) DEFAULT NULL,
  `erregistro_id` int(11) DEFAULT NULL,
  `datu_zaharrak` text DEFAULT NULL,
  `data` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

| Eremua | Edukia |
|---|---|
| `taula` | Aldatutako taula (`iruzkinak`) |
| `ekintza` | `UPDATE` edo `DELETE` |
| `erregistro_id` | Aldatutako erregistroaren `id`-a |
| `datu_zaharrak` | Aldaketaren aurreko balioak testu gisa |
| `data` | Noiz gertatu zen |

Taula hau **triggerrek bakarrik** betetzen dute (9. atala); aplikazioak ezin du bertan idatzi.

![`DESCRIBE historikoa`](irudiak/image25.png)
*`DESCRIBE historikoa`*

## 6. Ikuspegiak (VIEW)

Ikuspegiek aplikazioari behar dituen zutabeak bakarrik erakusten dizkiote. Guztiak `SQL SECURITY DEFINER` dira: kontsulta ikuspegiaren sortzailearen (`root`) baimenekin exekutatzen da, eta horregatik erabiltzaileak ikuspegia irakur dezake **azpiko taularako baimenik izan gabe**.

### 6.1 `v_erabiltzaileak` — pasahitzik gabe

```sql
CREATE ALGORITHM=UNDEFINED SQL SECURITY DEFINER VIEW `v_erabiltzaileak` AS
  SELECT `erabiltzaileak`.`id` AS `id`,
         `erabiltzaileak`.`username` AS `username`,
         `erabiltzaileak`.`rol` AS `rol`
  FROM `erabiltzaileak`;
```

`password_hash` zutabea **ez da agertzen**: inork ezin ditu hash-ak irakurri ikuspegitik.

### 6.2 `v_iruzkinak` — iruzkinak, berrienetik hasita

```sql
CREATE ALGORITHM=UNDEFINED SQL SECURITY DEFINER VIEW `v_iruzkinak` AS
  SELECT `iruzkinak`.`id` AS `id`,
         `iruzkinak`.`erabiltzailea` AS `erabiltzailea`,
         `iruzkinak`.`mezua` AS `mezua`,
         `iruzkinak`.`data` AS `data`
  FROM `iruzkinak`
  ORDER BY `iruzkinak`.`data` DESC;
```

Intranetaren iruzkin-taula ikuspegi honetatik betetzen da.

![`SELECT * FROM v_iruzkinak`](irudiak/image14.png)
*`SELECT * FROM v_iruzkinak`*

### 6.3 `v_sentsore_datuak`

```sql
CREATE ALGORITHM=UNDEFINED SQL SECURITY DEFINER VIEW `v_sentsore_datuak` AS
  SELECT `sentsore_datuak`.`id` AS `id`,
         `sentsore_datuak`.`tenperatura` AS `tenperatura`,
         `sentsore_datuak`.`hezetasuna` AS `hezetasuna`,
         `sentsore_datuak`.`data` AS `data`
  FROM `sentsore_datuak`
  ORDER BY `sentsore_datuak`.`data` DESC;
```

### 6.4 `v_historikoa` — auditoreentzat

```sql
CREATE ALGORITHM=UNDEFINED SQL SECURITY DEFINER VIEW `v_historikoa` AS
  SELECT `historikoa`.`id` AS `id`,
         `historikoa`.`taula` AS `taula`,
         `historikoa`.`ekintza` AS `ekintza`,
         `historikoa`.`erregistro_id` AS `erregistro_id`,
         `historikoa`.`datu_zaharrak` AS `datu_zaharrak`,
         `historikoa`.`data` AS `data`
  FROM `historikoa`
  ORDER BY `historikoa`.`data` DESC;
```

`rol_auditorea` rolak ikuspegi hau irakur dezake, baina ez `historikoa` taula (ikus 13.2 proba).

![Lau ikuspegien definizioa (`information_schema.VIEWS`)](irudiak/image31.png)
*Lau ikuspegien definizioa (`information_schema.VIEWS`)*

## 7. Funtzioak (FUNCTION)

Funtzioek **balio bakar bat** itzultzen dute eta `SELECT` baten barruan erabil daitezke.

### 7.1 `fn_iruzkin_kopurua(p_user)` — erabiltzaile baten iruzkin kopurua

```sql
DELIMITER ;;
CREATE FUNCTION `fn_iruzkin_kopurua`(p_user VARCHAR(50)) RETURNS int(11)
    DETERMINISTIC
BEGIN
    DECLARE v_kop INT;
    SELECT COUNT(*) INTO v_kop FROM iruzkinak WHERE erabiltzailea = p_user;
    RETURN v_kop;
END ;;
DELIMITER ;
```

- **Sarrera:** erabiltzaile-izena.
- **Irteera:** zenbaki osoa.
- **Erabilera:** intranetaren iruzkin-orriko izenburuan: *"Langileen Iruzkinak (Zure iruzkin kopurua: N)"*.

```sql
SELECT fn_iruzkin_kopurua('admin');   -- 2
```

![`SHOW CREATE FUNCTION fn_iruzkin_kopurua`](irudiak/image9.png)
*`SHOW CREATE FUNCTION fn_iruzkin_kopurua`*

### 7.2 `fn_batezbesteko_tenperatura()` — batez besteko tenperatura

```sql
DELIMITER ;;
CREATE FUNCTION `fn_batezbesteko_tenperatura`() RETURNS decimal(5,2)
    DETERMINISTIC
BEGIN
    DECLARE v_media DECIMAL(5,2);
    SELECT AVG(tenperatura) INTO v_media FROM sentsore_datuak;
    RETURN IFNULL(v_media, 0.00);
END ;;
DELIMITER ;
```

`IFNULL(…, 0.00)` erabiltzen da taula hutsik dagoenean `NULL` ez itzultzeko.

```sql
SELECT fn_batezbesteko_tenperatura();   -- 0.00 (taula hutsik: irakurketak MongoDBn daude)
```

![`SHOW CREATE FUNCTION fn_batezbesteko_tenperatura`](irudiak/image4.png)
*`SHOW CREATE FUNCTION fn_batezbesteko_tenperatura`*

## 8. Prozedurak (PROCEDURE)

Prozedurak dira aplikazioak datuak **aldatzeko** duen bide bakarra. Abantailak:

- SQL logika datu-basean dago, ez PHPn.
- Aplikazioaren erabiltzaileak `EXECUTE` baimena baino ez du behar (ez `INSERT`/`DELETE` tauletan).
- Parametroak motatuta daude (`INT`, `VARCHAR(50)`…) → SQL injekzioaren aurkako beste geruza bat.

### 8.1 `sp_login` — autentifikazioa

```sql
DELIMITER ;;
CREATE PROCEDURE `sp_login`(IN p_user VARCHAR(50))
BEGIN
    SELECT id, username, password_hash, rol FROM erabiltzaileak WHERE username = p_user;
END ;;
DELIMITER ;
```
![login procedure](irudiak/image24.png)
Prozedurak **ez du pasahitza egiaztatzen**: hash-a itzultzen du, eta PHPk `password_verify()` egiten du. Horrela pasahitza ez da inoiz testu lauan bidaltzen datu-basera.

![`SHOW CREATE PROCEDURE sp_login`](irudiak/image33.png)
*`SHOW CREATE PROCEDURE sp_login`*

### 8.2 `sp_gehitu_iruzkina` — iruzkina txertatu

```sql
DELIMITER ;;
CREATE PROCEDURE `sp_gehitu_iruzkina`(IN p_user VARCHAR(50), IN p_mezua TEXT)
BEGIN
    INSERT INTO iruzkinak (erabiltzailea, mezua) VALUES (p_user, p_mezua);
END ;;
DELIMITER ;
```

![`SHOW CREATE PROCEDURE sp_gehitu_iruzkina`](irudiak/image13.png)
*`SHOW CREATE PROCEDURE sp_gehitu_iruzkina`*

![`CALL sp_gehitu_iruzkina(...)` proba](irudiak/image15.png)
*`CALL sp_gehitu_iruzkina(...)` proba*

### 8.3 `sp_ezabatu_iruzkina` — iruzkina ezabatu

```sql
DELIMITER ;;
CREATE PROCEDURE `sp_ezabatu_iruzkina`(IN p_id INT)
BEGIN
    DELETE FROM iruzkinak WHERE id = p_id;
END ;;
DELIMITER ;
```

Ezabaketak `tr_iruzkinak_delete` triggerra abiarazten du (9. atala).

![`SHOW CREATE PROCEDURE sp_ezabatu_iruzkina`](irudiak/image26.png)
*`SHOW CREATE PROCEDURE sp_ezabatu_iruzkina`*

![`CALL sp_ezabatu_iruzkina(1)` proba](irudiak/image19.png)
*`CALL sp_ezabatu_iruzkina(1)` proba*

### 8.4 `sp_lortu_iruzkinak` — iruzkinak zerrendatu

```sql
DELIMITER ;;
CREATE PROCEDURE `sp_lortu_iruzkinak`()
BEGIN
    SELECT erabiltzailea, mezua, data FROM iruzkinak ORDER BY data DESC;
END ;;
DELIMITER ;
```

![`SHOW CREATE PROCEDURE sp_lortu_iruzkinak`](irudiak/image3.png)
*`SHOW CREATE PROCEDURE sp_lortu_iruzkinak`*

![`CALL sp_lortu_iruzkinak()` proba](irudiak/image36.png)
*`CALL sp_lortu_iruzkinak()` proba*

### 8.5 `sp_gorde_sentsorea` — irakurketa gorde

```sql
DELIMITER ;;
CREATE PROCEDURE `sp_gorde_sentsorea`(IN p_temp DECIMAL(5,2), IN p_hum DECIMAL(5,2))
BEGIN
    INSERT INTO sentsore_datuak (tenperatura, hezetasuna) VALUES (p_temp, p_hum);
END ;;
DELIMITER ;
```

![`SHOW CREATE PROCEDURE sp_gorde_sentsorea`](irudiak/image22.png)
*`SHOW CREATE PROCEDURE sp_gorde_sentsorea`*

### 8.6 `sp_lortu_sentsorea` — azken 20 irakurketak

```sql
DELIMITER ;;
CREATE PROCEDURE `sp_lortu_sentsorea`()
BEGIN
    SELECT tenperatura, hezetasuna, data FROM sentsore_datuak ORDER BY data DESC LIMIT 20;
END ;;
DELIMITER ;
```

![`SHOW CREATE PROCEDURE sp_lortu_sentsorea`](irudiak/image28.png)
*`SHOW CREATE PROCEDURE sp_lortu_sentsorea`*

### 8.7 Laburpena

| Prozedura | Parametroak | Eragiketa | Intranetak erabiltzen du |
|---|---|---|---|
| `sp_login` | `p_user VARCHAR(50)` | SELECT | ✅ Login (LDAPren ordezkoa) |
| `sp_gehitu_iruzkina` | `p_user VARCHAR(50)`, `p_mezua TEXT` | INSERT | ✅ Iruzkina argitaratu |
| `sp_ezabatu_iruzkina` | `p_id INT` | DELETE | ✅ Kudeaketa-panela |
| `sp_lortu_iruzkinak` | — | SELECT | (ikuspegia erabiltzen da) |
| `sp_gorde_sentsorea` | `p_temp`, `p_hum DECIMAL(5,2)` | INSERT | — |
| `sp_lortu_sentsorea` | — | SELECT | — |

## 9. Triggerrak eta auditoria

Bi trigger daude `iruzkinak` taulan. Biak `AFTER` motakoak dira (eragiketa ondo amaitu ondoren exekutatzen dira) eta `OLD` erregistroa erabiltzen dute aurreko balioak gordetzeko.

### 9.1 `tr_iruzkinak_update`

```sql
DELIMITER ;;
CREATE TRIGGER tr_iruzkinak_update AFTER UPDATE ON iruzkinak
FOR EACH ROW BEGIN
    INSERT INTO historikoa (taula, ekintza, erregistro_id, datu_zaharrak)
    VALUES ('iruzkinak', 'UPDATE', OLD.id, CONCAT('User: ', OLD.erabiltzailea, ' | Msg: ', OLD.mezua));
END;;
DELIMITER ;
```

![`SHOW CREATE TRIGGER tr_iruzkinak_update`](irudiak/image34.png)
*`SHOW CREATE TRIGGER tr_iruzkinak_update`*

### 9.2 `tr_iruzkinak_delete`

```sql
DELIMITER ;;
CREATE TRIGGER tr_iruzkinak_delete AFTER DELETE ON iruzkinak
FOR EACH ROW BEGIN
    INSERT INTO historikoa (taula, ekintza, erregistro_id, datu_zaharrak)
    VALUES ('iruzkinak', 'DELETE', OLD.id, CONCAT('User: ', OLD.erabiltzailea, ' | Msg: ', OLD.mezua));
END;;
DELIMITER ;
```

![`SHOW CREATE TRIGGER tr_iruzkinak_delete`](irudiak/image5.png)
*`SHOW CREATE TRIGGER tr_iruzkinak_delete`*

### 9.3 Funtzionamendua

```sql
-- Iruzkin baten egilea zuzendu (UPDATE)
UPDATE iruzkinak SET erabiltzailea='admin' WHERE id=4;

SELECT * FROM v_historikoa;
```

```text
+----+-----------+---------+---------------+----------------------------------------------+---------------------+
| id | taula     | ekintza | erregistro_id | datu_zaharrak                                | data                |
+----+-----------+---------+---------------+----------------------------------------------+---------------------+
|  3 | iruzkinak | UPDATE  |             4 | User: 1 | Msg: Dokumentaziorako proba iruzkina | 2026-12-14 17:32:36 |
|  2 | iruzkinak | DELETE  |             1 | User: admin | Msg: Prueba jeje                | 2026-12-02 11:44:35 |
+----+-----------+---------+---------------+----------------------------------------------+---------------------+
```

- 2. erregistroa: intranetaren *Ezabatu* botoiak sortua (`sp_ezabatu_iruzkina` → `tr_iruzkinak_delete`).
- 3. erregistroa: eskuzko `UPDATE` batek sortua (`tr_iruzkinak_update`), aurreko balioarekin (`User: 1`).

## 10. Erabiltzaileak, rolak eta baimenak

### 10.1 Diseinua

| Printzipioa | Nola aplikatzen da |
|---|---|
| Pribilegio minimoa | Erabiltzaile bakoitzak bere lanerako baimenak bakarrik |
| Rolen bidezko kudeaketa | Baimenak rolei ematen zaizkie, ez erabiltzaileei zuzenean |
| Jatorriaren murrizketa | Inork ez du `%` host-a; IP edo sare zehatz batetik bakarrik |
| Kapsulatzea | Aplikazioak `EXECUTE` + ikuspegien `SELECT` bakarrik |

### 10.2 Rolak

#### `rol_intranet_app` — intranetaren aplikazioa

```sql
CREATE ROLE rol_intranet_app;

-- Ikuspegiak irakurri
GRANT SELECT ON biohealth_db.v_iruzkinak       TO rol_intranet_app;
GRANT SELECT ON biohealth_db.v_erabiltzaileak  TO rol_intranet_app;
GRANT SELECT ON biohealth_db.v_sentsore_datuak TO rol_intranet_app;

-- Prozedurak exekutatu
GRANT EXECUTE ON PROCEDURE biohealth_db.sp_login            TO rol_intranet_app;
GRANT EXECUTE ON PROCEDURE biohealth_db.sp_gehitu_iruzkina  TO rol_intranet_app;
GRANT EXECUTE ON PROCEDURE biohealth_db.sp_ezabatu_iruzkina TO rol_intranet_app;
GRANT EXECUTE ON PROCEDURE biohealth_db.sp_lortu_iruzkinak  TO rol_intranet_app;
GRANT EXECUTE ON PROCEDURE biohealth_db.sp_gorde_sentsorea  TO rol_intranet_app;
GRANT EXECUTE ON PROCEDURE biohealth_db.sp_lortu_sentsorea  TO rol_intranet_app;

-- Funtzioak exekutatu
GRANT EXECUTE ON FUNCTION biohealth_db.fn_iruzkin_kopurua          TO rol_intranet_app;
GRANT EXECUTE ON FUNCTION biohealth_db.fn_batezbesteko_tenperatura TO rol_intranet_app;
```

Rol honek **ez du** `SELECT`, `INSERT`, `UPDATE` edo `DELETE` baimenik oinarrizko tauletan.

#### `rol_auditorea` — irakurtzeko soilik

```sql
CREATE ROLE IF NOT EXISTS rol_auditorea;
GRANT SELECT ON biohealth_db.v_historikoa      TO rol_auditorea;
GRANT SELECT ON biohealth_db.v_iruzkinak       TO rol_auditorea;
GRANT SELECT ON biohealth_db.v_erabiltzaileak  TO rol_auditorea;
GRANT SELECT ON biohealth_db.v_sentsore_datuak TO rol_auditorea;
```

#### `rol_dba` — datu-basearen administratzailea

```sql
CREATE ROLE IF NOT EXISTS rol_dba;
GRANT ALL PRIVILEGES ON biohealth_db.* TO rol_dba;
```

### 10.3 Erabiltzaileak

```sql
-- Intranetaren aplikazioa: 192.168.10.4-tik bakarrik
CREATE USER 'intra_user'@'192.168.10.4' IDENTIFIED BY '********';
GRANT rol_intranet_app TO 'intra_user'@'192.168.10.4';
SET DEFAULT ROLE rol_intranet_app FOR 'intra_user'@'192.168.10.4';

-- Auditorea: LANetik
CREATE USER IF NOT EXISTS 'auditor_bio'@'192.168.10.%' IDENTIFIED BY '********';
GRANT rol_auditorea TO 'auditor_bio'@'192.168.10.%';
SET DEFAULT ROLE rol_auditorea FOR 'auditor_bio'@'192.168.10.%';

-- DBA: LANetik
CREATE USER IF NOT EXISTS 'dba_bio'@'192.168.10.%' IDENTIFIED BY '********';
GRANT rol_dba TO 'dba_bio'@'192.168.10.%';
SET DEFAULT ROLE rol_dba FOR 'dba_bio'@'192.168.10.%';

FLUSH PRIVILEGES;
```

> 🔒 Pasahitzak ez dira dokumentazio publikoan argitaratzen.

### 10.4 Egungo egoera

```text
MariaDB> SELECT user, host, is_role, default_role FROM mysql.user;
+------------------+--------------+---------+------------------+
| user             | host         | is_role | default_role     |
+------------------+--------------+---------+------------------+
| root             | localhost    | N       |                  |
| admin_bio        | 192.168.10.% | N       |                  |
| intra_user       | 192.168.10.4 | N       | rol_intranet_app |
| rol_intranet_app |              | Y       |                  |
| rol_auditorea    |              | Y       |                  |
| rol_dba          |              | Y       |                  |
| auditor_bio      | 192.168.10.% | N       | rol_auditorea    |
| dba_bio          | 192.168.10.% | N       | rol_dba          |
+------------------+--------------+---------+------------------+
```

```text
MariaDB> SHOW GRANTS FOR rol_intranet_app;
GRANT USAGE ON *.* TO `rol_intranet_app`
GRANT SELECT ON `biohealth_db`.`v_sentsore_datuak` TO `rol_intranet_app`
GRANT SELECT ON `biohealth_db`.`v_erabiltzaileak` TO `rol_intranet_app`
GRANT SELECT ON `biohealth_db`.`v_iruzkinak` TO `rol_intranet_app`
GRANT EXECUTE ON PROCEDURE `biohealth_db`.`sp_gehitu_iruzkina` TO `rol_intranet_app`
GRANT EXECUTE ON PROCEDURE `biohealth_db`.`sp_lortu_sentsorea` TO `rol_intranet_app`
GRANT EXECUTE ON PROCEDURE `biohealth_db`.`sp_login` TO `rol_intranet_app`
GRANT EXECUTE ON PROCEDURE `biohealth_db`.`sp_lortu_iruzkinak` TO `rol_intranet_app`
GRANT EXECUTE ON PROCEDURE `biohealth_db`.`sp_ezabatu_iruzkina` TO `rol_intranet_app`
GRANT EXECUTE ON PROCEDURE `biohealth_db`.`sp_gorde_sentsorea` TO `rol_intranet_app`
GRANT EXECUTE ON FUNCTION `biohealth_db`.`fn_batezbesteko_tenperatura` TO `rol_intranet_app`
GRANT EXECUTE ON FUNCTION `biohealth_db`.`fn_iruzkin_kopurua` TO `rol_intranet_app`
```

![`SHOW GRANTS FOR rol_intranet_app`](irudiak/image10.png)
*`SHOW GRANTS FOR rol_intranet_app`*
![](irudiak/image29.png)
![](irudiak/image35.png)

### 10.5 Baimen-matrizea

| | Taulak | Ikuspegiak | Prozedurak | Funtzioak | Beste DBak | Host-a |
|---|---|---|---|---|---|---|
| `intra_user` | ❌ | ✅ SELECT (3) | ✅ EXECUTE (6) | ✅ EXECUTE (2) | ❌ | 192.168.10.4 |
| `auditor_bio` | ❌ | ✅ SELECT (4) | ❌ | ❌ | ❌ | 192.168.10.% |
| `dba_bio` | ✅ ALL | ✅ ALL | ✅ ALL | ✅ ALL | ❌ | 192.168.10.% |
| `admin_bio` | ✅ ALL | ✅ ALL | ✅ ALL | ✅ ALL | ✅ | 192.168.10.% |

## 11. Aplikazioarekiko integrazioa

Intranetaren pluginak (`192.168.10.4`) PDO bidez konektatzen da, **kontsulta prestatuekin** beti:

```php
function bh_get_db() {
    $host = '192.168.10.3';
    $db   = 'biohealth_db';
    $user = 'intra_user';
    $pass = '********';
    return new PDO("mysql:host=$host;dbname=$db;charset=utf8mb4", $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION
    ]);
}
```
![Datu Basearen konexioa](irudiak/image18.png)

| Ekintza intranetean | SQL deia |
|---|---|
| Login (ordezkoa) | `CALL sp_login(?)` + PHP `password_verify()` |
| Iruzkina argitaratu | `CALL sp_gehitu_iruzkina(?, ?)` |
| Iruzkinak zerrendatu | `SELECT id, erabiltzailea, mezua, data FROM v_iruzkinak` |
| Iruzkin kopurua | `SELECT fn_iruzkin_kopurua(?)` |
| Iruzkina ezabatu | `CALL sp_ezabatu_iruzkina(?)` |

```php
// Iruzkina argitaratu
$stmt = $pdo->prepare("CALL sp_gehitu_iruzkina(?, ?)");
$stmt->execute([$_SESSION['bh_user'], $_POST['bh_mezua']]);
$stmt->closeCursor();

// Ezabatu (id-a zenbaki oso bihurtuta)
$stmt = $pdo->prepare("CALL sp_ezabatu_iruzkina(?)");
$stmt->execute([(int)$_GET['bh_ezabatu']]);
$stmt->closeCursor();

// Ikuspegia + funtzioa
$iruzkinak = $pdo->query("SELECT id, erabiltzailea, mezua, data FROM v_iruzkinak")->fetchAll(PDO::FETCH_ASSOC);
$stmt_kop = $pdo->prepare("SELECT fn_iruzkin_kopurua(?)");
$stmt_kop->execute([$_SESSION['bh_user']]);
$kop = $stmt_kop->fetchColumn();
```

`closeCursor()` beharrezkoa da `CALL` baten ondoren: prozedurek emaitza-multzo gehigarri bat itzultzen dute, eta itxi ezean hurrengo kontsultak *"Commands out of sync"* errorea emango luke.

Plugin osoaren azalpena: [WAE](../02_WAE_IAW/).

![`intra_user` intranet zerbitzaritik (192.168.10.4) konektatuta](irudiak/image6.png)
*`intra_user` intranet zerbitzaritik (192.168.10.4) konektatuta*

## 12. MongoDB: sentsoreen datuak

### 12.1 Zergatik MongoDB

| Irizpidea | MongoDB |
|---|---|
| Datuen egitura | Sentsore bakoitzak eremu desberdinak izan ditzake (eskema malgua) |
| Idazketa-maiztasuna | Irakurketa asko segundoko → idazketa azkarrak |
| Kontsultak | Denbora-tarteen araberako agregazioak (`$match`, `$group`) |

### 12.2 Datu-fluxua

```text
Arduino (DHT22: tenperatura/hezetasuna · soinu-sentsorea · ur-maila)
   │  USB serie-ataka
   ▼
Python scripta (PC fisikoa: pyserial + pymongo)
   │  WireGuard VPN → IsardVDI sarea
   ▼
MongoDB · 192.168.10.3:27017 · biohealth_nosql.lecturas_sensores
   │  MongoDB PHP driver (agregazioa + kontsulta)
   ▼
Intraneta · [bh_sentsorea] shortcode-a
```

![WireGuard tunela (PC fisikoa → IsardVDI)](irudiak/image23.png)
*WireGuard tunela (PC fisikoa → IsardVDI)*

![Python scripta (1/2): konexioa eta patroia](irudiak/image17.png)
*Python scripta (1/2): konexioa eta patroia*

![Python scripta (2/2): irakurketa eta `insert_one`](irudiak/image8.png)
*Python scripta (2/2): irakurketa eta `insert_one`*

### 12.3 Dokumentuaren egitura

```text
$ mongosh --quiet biohealth_nosql --eval "printjson(db.lecturas_sensores.find().sort({_id:-1}).limit(1).toArray())"
[
  {
    _id: ObjectId('6b07e268c60e0b77f1c3676a'),
    gela: 'Laborategia 1',
    humedad: 42.2,
    temperatura: 24.5,
    db_aprox: 41,
    nivel_agua: 0,
    agua_raw: 3,
    fecha: ISODate('2026-11-26T08:40:24.356Z'),
    fecha_texto: '2026-11-26 08:40:24'
  }
]
```

| Eremua | Mota | Azalpena |
|---|---|---|
| `gela` | string | Sentsorearen kokapena |
| `temperatura` | double | °C |
| `humedad` | double | % |
| `db_aprox` | int | Zarata-maila gutxi gorabehera (dB) |
| `nivel_agua` | int | Ur-maila (%) |
| `agua_raw` | int | Ur-sentsorearen balio gordina |
| `fecha` | ISODate | Ordenatzeko data |
| `fecha_texto` | string | `YYYY-MM-DD HH:MM:SS`, eguneko iragazkia `^YYYY-MM-DD` regex bidez |

```text
$ mongosh --quiet --eval "…countDocuments()…"
biohealth_nosql.lecturas_sensores: 223
```

![`db.lecturas_sensores.findOne()`](irudiak/image32.png)
*`db.lecturas_sensores.findOne()`*

### 12.4 Intranetak egiten dituen kontsultak

Eguneko batez bestekoa (agregazioa):

```javascript
db.lecturas_sensores.aggregate([
  { $match: { fecha_texto: /^2026-11-26/ } },
  { $group: {
      _id: null,
      avg_temp: { $avg: "$temperatura" },
      avg_hum:  { $avg: "$humedad" },
      avg_db:   { $avg: "$db_aprox" },
      avg_agua: { $avg: "$nivel_agua" }
  } }
])
```

Azken 10 irakurketak:

```javascript
db.lecturas_sensores.find().sort({ fecha: -1 }).limit(10)
```

PHPko inplementazioa: [WAE · 7. atala](../02_WAE_IAW/#7-sentsoreen-panela-mongodb).

![`[bh_sentsorea]` shortcode-aren kodea (PHP)](irudiak/image7.png)
*`[bh_sentsorea]` shortcode-aren kodea (PHP)*

![Emaitza intranetean: sentsoreen panela](irudiak/image30.png)
*Emaitza intranetean: sentsoreen panela*

## 13. Egiaztapenak eta probak

### 13.1 Objektuen zerrenda

```text
MariaDB [biohealth_db]> SHOW FULL TABLES;
erabiltzaileak     BASE TABLE
historikoa         BASE TABLE
iruzkinak          BASE TABLE
sentsore_datuak    BASE TABLE
v_erabiltzaileak   VIEW
v_historikoa       VIEW
v_iruzkinak        VIEW
v_sentsore_datuak  VIEW

MariaDB> SELECT routine_type, routine_name FROM information_schema.routines WHERE routine_schema='biohealth_db';
FUNCTION   fn_batezbesteko_tenperatura
FUNCTION   fn_iruzkin_kopurua
PROCEDURE  sp_ezabatu_iruzkina
PROCEDURE  sp_gehitu_iruzkina
PROCEDURE  sp_gorde_sentsorea
PROCEDURE  sp_login
PROCEDURE  sp_lortu_iruzkinak
PROCEDURE  sp_lortu_sentsorea

MariaDB> SELECT trigger_name, action_timing, event_manipulation, event_object_table
         FROM information_schema.triggers WHERE trigger_schema='biohealth_db';
tr_iruzkinak_update   AFTER   UPDATE   iruzkinak
tr_iruzkinak_delete   AFTER   DELETE   iruzkinak
```

![`SHOW FULL TABLES`](irudiak/image21.png)
*`SHOW FULL TABLES`*

### 13.2 Rolen murrizketa (intranet zerbitzaritik, 192.168.10.4)

```text
$ mysql -h 192.168.10.3 -u auditor_bio -p -e "SELECT COUNT(*) AS v_historikoa FROM biohealth_db.v_historikoa"
+--------------+
| v_historikoa |
+--------------+
|            2 |
+--------------+

$ mysql -h 192.168.10.3 -u auditor_bio -p -e "SELECT COUNT(*) FROM biohealth_db.historikoa"
ERROR 1142 (42000) at line 1: SELECT command denied to user 'auditor_bio'@'192.168.10.4' for table 'historikoa'

$ mysql -h 192.168.10.3 -u dba_bio -p -e "SELECT COUNT(*) AS historikoa FROM biohealth_db.historikoa"
+------------+
| historikoa |
+------------+
|          2 |
+------------+
```

✅ Auditoreak ikuspegia irakur dezake, baina ez taula. ✅ DBAk dena irakur dezake.

![`intra_user`-ek ezin du taula irakurri (ERROR 1142), baina prozedura exekuta dezake](irudiak/image12.png)
*`intra_user`-ek ezin du taula irakurri (ERROR 1142), baina prozedura exekuta dezake*

### 13.3 Muturretik muturrerako proba (intranetetik)

| Urratsa | Ekintza | Objektua | Emaitza |
|---|---|---|---|
| 1 | Saioa hasi (LDAP gabe) | `sp_login` + `password_verify` | Ongietorri-panela |
| 2 | Iruzkina argitaratu | `sp_gehitu_iruzkina` | Taulan agertzen da |
| 3 | Kopurua ikusi | `fn_iruzkin_kopurua` | *"Zure iruzkin kopurua: N"* |
| 4 | Ezabatu | `sp_ezabatu_iruzkina` | Taulatik desagertzen da |
| 5 | Auditoria | `tr_iruzkinak_delete` → `v_historikoa` | `DELETE` erregistroa |

## 14. Mantentze-lanak

### 14.1 Babeskopiak

```bash
# biohealth_db osoa (egitura + datuak + rutinak + triggerrak)
mysqldump --routines --triggers biohealth_db > /root/biohealth_db_$(date +%F).sql

# Leheneratu
mysql biohealth_db < /root/biohealth_db_YYYY-MM-DD.sql
```

`wordpress` datu-basearen babeskopia automatikoa intranet zerbitzaritik egiten da (`mysqldump -h 192.168.10.3 …`, ikus [WAE · babeskopiak](../02_WAE_IAW/#10-babeskopiak-2-sistema)).

### 14.2 Kontsulta erabilgarriak

```sql
-- Nork du zer baimen?
SHOW GRANTS FOR 'intra_user'@'192.168.10.4';
SHOW GRANTS FOR rol_intranet_app;

-- Objektu baten definizioa
SHOW CREATE VIEW v_iruzkinak;
SHOW CREATE PROCEDURE sp_login;
SHOW CREATE FUNCTION fn_iruzkin_kopurua;
SHOW CREATE TRIGGER tr_iruzkinak_delete;
```

## 15. Hobekuntzak eta ondorioak

### Lortutakoa

- ✅ 4 taula, 4 ikuspegi, 2 funtzio, 6 prozedura eta 2 trigger, guztiak `SQL SECURITY DEFINER`.
- ✅ 3 rol (`rol_intranet_app`, `rol_auditorea`, `rol_dba`) eta erabiltzaile bakoitza bere host-era mugatuta.
- ✅ Aplikazioak ez du tauletarako sarbide zuzenik.
- ✅ Pasahitzak bcrypt hash gisa; kontsulta prestatuak beti.
- ✅ Auditoria automatikoa.
- ✅ Datu erlazionalak MariaDBn eta sentsoreenak MongoDBn.

### Hobetzeko

| Arloa | Proposamena |
|---|---|
| MongoDB | `security.authorization: enabled` aktibatu eta Pythonentzako (`readWrite`) eta intranetarentzako (`read`) erabiltzaileak sortu; `bindIp` LAN interfazera mugatu |
| `admin_bio` | `ALL ON *.*` ordez, `wordpress.*` datu-basera mugatutako erabiltzaile bat |
| Suebakia | `ufw` aktibatu `db01`-en: 3306 eta 27017 192.168.10.0/24-tik bakarrik |
| Ezabaketa | `sp_ezabatu_iruzkina`-k egilea edo `admin` rola egiaztatzea |
| Sentsoreak | Python scriptak `sp_gorde_sentsorea` ere deitzea, MariaDBn ere historikoa izateko |

## 16. Eranskina: SQL script osoa

`biohealth_db`-ren egitura osoa (`mysqldump --no-data --routines --triggers`), zerbitzaritik zuzenean ateratakoa. Fitxategia: [`kodea/biohealth_db.sql`](kodea/biohealth_db.sql).

```sql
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
```

[⬅ Hasierara itzuli](../)
