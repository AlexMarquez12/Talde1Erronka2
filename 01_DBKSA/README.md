# 01 · DBKSA — Datu-baseen kudeaketa-sistemak

**Arduraduna:** Alex Marquez · **Zerbitzaria:** `db01` (192.168.10.3) · Ubuntu Server 20.04 · MariaDB 10.3.39 · MongoDB

[⬅ Hasierara itzuli](../)

---

## Aurkibidea

1. [Sarrera eta arkitektura](#1-sarrera-eta-arkitektura)
2. [Zerbitzarirako sarbidea](#2-zerbitzarirako-sarbidea)
3. [Datu-basearen egitura (biohealth_db)](#3-datu-basearen-egitura-biohealth_db)
4. [Erabiltzaileak, rolak eta baimenak](#4-erabiltzaileak-rolak-eta-baimenak)
5. [Ikuspegi pertsonalizatuak](#5-ikuspegi-pertsonalizatuak)
6. [Funtzioak](#6-funtzioak)
7. [Prozedurak](#7-prozedurak)
8. [Triggerrak eta auditoria](#8-triggerrak-eta-auditoria)
9. [MongoDB eta sentsoreak](#9-mongodb-eta-sentsoreak)
10. [Egiaztapenak](#10-egiaztapenak)
11. [Hobekuntzak eta ondorioak](#11-hobekuntzak-eta-ondorioak)

---

## 1. Sarrera eta arkitektura

BioHealth-en datu-baseak zerbitzari dedikatu batean daude (`db01`, 192.168.10.3). Bertan bi motor daude:

| Motorra | Datu-basea | Erabilera |
|---|---|---|
| MariaDB 10.3.39 | `biohealth_db` | Intranetaren datuak: langileak, iruzkinak, auditoria |
| MariaDB 10.3.39 | `wordpress`, `glpi`, `pazienteak`, `telekontsultak_db` | Intranetaren WordPress-a, GLPI eta beste zerbitzuak |
| MongoDB | `biohealth_nosql` | CPDko ingurumen-sentsoreen irakurketak (denbora errealean) |

Diseinuaren oinarria **pribilegio minimoaren printzipioa** eta **kapsulatzea** da:

- Web aplikazioak (192.168.10.4) **ez du sarbide zuzenik oinarrizko tauletara**.
- Aplikaziotik egiten den guztia **prozedura gordeen** (`CALL sp_...`), **funtzioen** eta **ikuspegien** bidez egiten da.
- Aldaketa eta ezabaketa kritikoak **triggerren** bidez erregistratzen dira automatikoki `historikoa` taulan.

## 2. Zerbitzarirako sarbidea

MariaDB sare lokalean entzuten du, baina kanpotik ezin da sartu:

```text
$ ss -tlnp | grep -E '3306|27017'
LISTEN 0 80    0.0.0.0:3306   0.0.0.0:*  users:(("mysqld",...))
LISTEN 0 4096  0.0.0.0:27017  0.0.0.0:*  users:(("mongod",...))
```

- `/etc/mysql/mariadb.conf.d/50-server.cnf` → `bind-address = 0.0.0.0` (LAN interfazean entzuteko).
- **Perimetroa:** `fw01` (pfSense) suebakiak 3306 eta 27017 atakak blokeatzen ditu kanpotik eta DMZtik; LANeko trafikoa bakarrik onartzen da.
- **Host bidezko murrizketa:** erabiltzaile batek ere ez du `%` komodina; guztiak `192.168.10.4` edo `192.168.10.%` jatorrira lotuta daude (ikus 4. atala).

## 3. Datu-basearen egitura (biohealth_db)

| Taula | Helburua | Eremu nagusiak |
|---|---|---|
| `erabiltzaileak` | Intranetaren tokiko erabiltzaileak (LDAParen ordezko sistema) | `id`, `username` (UNIQUE), `password_hash`, `rol` |
| `iruzkinak` | Langileen iruzkinak intranetean | `id`, `erabiltzailea`, `mezua`, `data` |
| `sentsore_datuak` | Sentsoreen irakurketa erlazionalak (aukerakoa) | `id`, `tenperatura`, `hezetasuna`, `data` |
| `historikoa` | Auditoria: iruzkinen aldaketak eta ezabaketak | `id`, `taula`, `ekintza`, `erregistro_id`, `datu_zaharrak`, `data` |

- Pasahitzak **ez dira inoiz testu lauan gordetzen**: `password_hash` eremuan PHPren `password_hash()` (bcrypt) emaitza gordetzen da, eta login-ean `password_verify()` erabiltzen da.
- `data` eremuek `DEFAULT current_timestamp()` dute.

## 4. Erabiltzaileak, rolak eta baimenak

### 4.1 Rolak (taldeak)

Hiru rol sortu dira, bakoitza funtzio batekin:

| Rola | Baimenak | Nork erabiltzen du |
|---|---|---|
| `rol_intranet_app` | `EXECUTE` 6 prozedura eta 2 funtzioetan + `SELECT` 3 ikuspegitan (`v_iruzkinak`, `v_erabiltzaileak`, `v_sentsore_datuak`) | Intranetaren PHP aplikazioa |
| `rol_auditorea` | `SELECT` 4 ikuspegietan bakarrik (`v_historikoa` barne) | Auditoria / kontsulta-lanak (irakurtzeko soilik) |
| `rol_dba` | `ALL PRIVILEGES ON biohealth_db.*` | Datu-basearen administratzailea |

```sql
CREATE ROLE IF NOT EXISTS rol_auditorea;
GRANT SELECT ON biohealth_db.v_historikoa      TO rol_auditorea;
GRANT SELECT ON biohealth_db.v_iruzkinak       TO rol_auditorea;
GRANT SELECT ON biohealth_db.v_erabiltzaileak  TO rol_auditorea;
GRANT SELECT ON biohealth_db.v_sentsore_datuak TO rol_auditorea;

CREATE ROLE IF NOT EXISTS rol_dba;
GRANT ALL PRIVILEGES ON biohealth_db.* TO rol_dba;
```

### 4.2 Erabiltzaileak

| Erabiltzailea | Host-a | Rol lehenetsia | Erabilera |
|---|---|---|---|
| `intra_user` | `192.168.10.4` | `rol_intranet_app` | Intranetaren konexioa (PHP / PDO) |
| `auditor_bio` | `192.168.10.%` | `rol_auditorea` | Auditorea: ikuspegiak irakurri bakarrik |
| `dba_bio` | `192.168.10.%` | `rol_dba` | `biohealth_db`-ren administrazioa |
| `admin_bio` | `192.168.10.%` | — | WordPress-en datu-basea eta babeskopiak (`mysqldump`) |

```sql
CREATE USER 'auditor_bio'@'192.168.10.%' IDENTIFIED BY '********';
GRANT rol_auditorea TO 'auditor_bio'@'192.168.10.%';
SET DEFAULT ROLE rol_auditorea FOR 'auditor_bio'@'192.168.10.%';

CREATE USER 'dba_bio'@'192.168.10.%' IDENTIFIED BY '********';
GRANT rol_dba TO 'dba_bio'@'192.168.10.%';
SET DEFAULT ROLE rol_dba FOR 'dba_bio'@'192.168.10.%';
```

> 🔒 Pasahitzak ez dira dokumentazio publiko honetan argitaratzen.

`SET DEFAULT ROLE` erabiltzen denez, erabiltzaileak konektatzean rola automatikoki aktibatzen da (ez du `SET ROLE` egin beharrik).

## 5. Ikuspegi pertsonalizatuak

| Ikuspegia | Zer erakusten du | Zertarako |
|---|---|---|
| `v_erabiltzaileak` | `id`, `username`, `rol` (pasahitzaren hash-a **gabe**) | Erabiltzaile-zerrendak datu sentikorrik erakutsi gabe |
| `v_iruzkinak` | `id`, `erabiltzailea`, `mezua`, `data` (berrienetik zaharrenera) | Intranetaren iruzkin-taula |
| `v_sentsore_datuak` | Sentsoreen irakurketak formatu irakurgarrian | Monitorizazio-panela |
| `v_historikoa` | Auditoriaren erregistroak | Auditoreak (`rol_auditorea`) kontsultatzeko |

Ikuspegi guztiak `SQL SECURITY DEFINER` motakoak dira: erabiltzaileak ikuspegia irakur dezake, baina ez azpiko taula.

## 6. Funtzioak

| Funtzioa | Itzulera | Deskribapena | Non erabiltzen da |
|---|---|---|---|
| `fn_iruzkin_kopurua(erabiltzailea)` | `INT` | Erabiltzaile batek argitaratutako iruzkin kopurua (`COUNT(*)`) | Intranetaren iruzkin-orrian: *"Zure iruzkin kopurua: N"* |
| `fn_batezbesteko_tenperatura()` | `DECIMAL` | `sentsore_datuak`-eko batez besteko tenperatura (`AVG()`) | Monitorizazio-kontsultetarako prest (ikus 9. atala) |

Intranetak honela deitzen du (PHP, PDO, kontsulta prestatua):

```php
$stmt_kop = $pdo->prepare("SELECT fn_iruzkin_kopurua(?)");
$stmt_kop->execute([$_SESSION['bh_user']]);
```

## 7. Prozedurak

Intranetak datuak aldatzeko duen bide **bakarra** dira:

| Prozedura | Parametroak | Funtzioa |
|---|---|---|
| `sp_login` | `IN username` | Erabiltzailearen `password_hash` eta `rol` itzultzen ditu; PHPk `password_verify()` egiten du |
| `sp_gehitu_iruzkina` | `IN erabiltzailea, IN mezua` | Iruzkin berria txertatzen du |
| `sp_ezabatu_iruzkina` | `IN id` | Iruzkina ezabatzen du (→ `tr_iruzkinak_delete` triggerra abiarazten da) |
| `sp_lortu_iruzkinak` | — | Iruzkin guztiak ordenatuta itzultzen ditu |
| `sp_gorde_sentsorea` | `IN` neurketak (tenperatura, hezetasuna) | Irakurketa bat `sentsore_datuak`-en gordetzen du |
| `sp_lortu_sentsorea` | — | Azken irakurketak itzultzen ditu |

Intranetaren adibidea:

```php
$stmt = $pdo->prepare("CALL sp_gehitu_iruzkina(?, ?)");
$stmt->execute([$_SESSION['bh_user'], $_POST['bh_mezua']]);
```

Parametroak beti **kontsulta prestatuen** bidez pasatzen dira → SQL injekzioa saihesten da.

## 8. Triggerrak eta auditoria

| Triggerra | Noiz | Zer egiten du |
|---|---|---|
| `tr_iruzkinak_update` | `AFTER UPDATE ON iruzkinak` | Aurreko balioak (`OLD.*`) `historikoa`-n gordetzen ditu, `UPDATE` ekintzarekin |
| `tr_iruzkinak_delete` | `AFTER DELETE ON iruzkinak` | Ezabatutako iruzkinaren kopia `historikoa`-n gordetzen du, `DELETE` ekintzarekin |

Benetako adibidea (`v_historikoa`):

```text
+----+-----------+---------+---------------+----------------------------------------------+---------------------+
| id | taula     | ekintza | erregistro_id | datu_zaharrak                                | data                |
+----+-----------+---------+---------------+----------------------------------------------+---------------------+
|  3 | iruzkinak | UPDATE  |             4 | User: 1 | Msg: Dokumentaziorako proba iruzkina | 2026-12-14 17:32:36 |
|  2 | iruzkinak | DELETE  |             1 | User: admin | Msg: Prueba jeje                | 2026-12-02 11:44:35 |
+----+-----------+---------+---------------+----------------------------------------------+---------------------+
```

## 9. MongoDB eta sentsoreak

CPDko sentsoreen datuak **MongoDB**-n gordetzen dira, dokumentu malguak direlako eta maiztasun handiz idazten direlako.

```text
Arduino (DHT22 + soinua + ur-maila)
   │  USB serie-ataka
   ▼
Python scripta (PC fisikoa: pyserial + pymongo)
   │  WireGuard VPN (IsardVDI)
   ▼
MongoDB · 192.168.10.3:27017 · biohealth_nosql.lecturas_sensores
   │  MongoDB PHP driver
   ▼
Intraneta (192.168.10.4) · [bh_sentsorea] shortcode-a
```

Dokumentu baten adibidea (`biohealth_nosql.lecturas_sensores`, 223 dokumentu):

```json
{
  "_id": ObjectId("6b07e268c60e0b77f1c3676a"),
  "gela": "Laborategia 1",
  "humedad": 42.2,
  "temperatura": 24.5,
  "db_aprox": 41,
  "nivel_agua": 0,
  "agua_raw": 3,
  "fecha": ISODate("2026-11-26T08:40:24.356Z"),
  "fecha_texto": "2026-11-26 08:40:24"
}
```

- Intranetak **eguneko batez bestekoa** kalkulatzen du MongoDBko agregazio baten bidez (`$match` + `$group`), eta azken irakurketak taula batean erakusten ditu.
- `sentsore_datuak` taula erlazionala, `sp_gorde_sentsorea` eta `fn_batezbesteko_tenperatura` prest daude datuak MariaDBn ere gorde nahi izanez gero; gaur egun irakurketak MongoDBn bakarrik gordetzen dira.

## 10. Egiaztapenak

Rolen murrizketa intranet zerbitzaritik (192.168.10.4) probatuta:

```text
$ mysql -h 192.168.10.3 -u auditor_bio -p -e "SELECT COUNT(*) FROM biohealth_db.v_historikoa"
+--------------+
| v_historikoa |
|            2 |
+--------------+

$ mysql -h 192.168.10.3 -u auditor_bio -p -e "SELECT COUNT(*) FROM biohealth_db.historikoa"
ERROR 1142 (42000): SELECT command denied to user 'auditor_bio'@'192.168.10.4' for table 'historikoa'
```

Objektuen zerrenda:

```sql
SELECT routine_type, routine_name, security_type
FROM information_schema.routines WHERE routine_schema='biohealth_db';
-- 2 FUNCTION + 6 PROCEDURE, guztiak DEFINER

SELECT trigger_name, action_timing, event_manipulation
FROM information_schema.triggers WHERE trigger_schema='biohealth_db';
-- tr_iruzkinak_update AFTER UPDATE · tr_iruzkinak_delete AFTER DELETE
```

Muturretik muturrerako fluxua: login (`sp_login`) → iruzkina argitaratu (`sp_gehitu_iruzkina`) → zerrenda (`v_iruzkinak` + `fn_iruzkin_kopurua`) → ezabatu (`sp_ezabatu_iruzkina`) → `historikoa`-n erregistratuta (`tr_iruzkinak_delete`).

## 11. Hobekuntzak eta ondorioak

- ✅ Aplikazioak ez du tauletarako sarbide zuzenik: dena prozedura, funtzio eta ikuspegien bidez.
- ✅ Hiru rol, funtzioaren arabera, eta erabiltzaile bakoitza bere host-era mugatuta.
- ✅ Auditoria automatikoa triggerren bidez.
- 🔧 **Hobetzeko:** MongoDBk `bindIp: 0.0.0.0` du eta autentifikaziorik gabe dago; hurrengo urratsa `security.authorization: enabled` aktibatzea eta Python scriptarentzako eta intranetarentzako erabiltzaile bereziak sortzea da.
- 🔧 **Hobetzeko:** `admin_bio` erabiltzaileak `ALL PRIVILEGES ON *.*` du (WordPress-ek eta babeskopiak erabiltzen dute); `wordpress` datu-basera mugatutako erabiltzaile bat sortzea gomendatzen da.
