# 02 · WAE / IAW — Web aplikazioen ezarpena

**Arduraduna:** Alex Marquez · **Zerbitzaria:** `intranet` (192.168.10.4) · Ubuntu Server 20.04 · Apache2 · PHP 7.4 · WordPress (Astra) · GLPI 10.0.12

**URLa:** `https://intranet.biohealth.local`

[⬅ Hasierara itzuli](../)

---

## Aurkibidea

1. [Arkitektura](#1-arkitektura)
2. [Datu-fluxuaren diagrama](#2-datu-fluxuaren-diagrama)
3. [biohealth-intranet plugina](#3-biohealth-intranet-plugina)
4. [Login sistemak](#4-login-sistemak)
5. [Iruzkinak](#5-iruzkinak)
6. [Sentsoreen panela (MongoDB)](#6-sentsoreen-panela-mongodb)
7. [Kanpo-liburutegirik gabe](#7-kanpo-liburutegirik-gabe)
8. [Diseinu korporatiboa](#8-diseinu-korporatiboa)
9. [HTTPS eta URLak](#9-https-eta-urlak)
10. [Babeskopiak (2 sistema)](#10-babeskopiak-2-sistema)
11. [GLPI integrazioa](#11-glpi-integrazioa)
12. [Egiaztapenak](#12-egiaztapenak)
13. [Hobekuntzak](#13-hobekuntzak)

---

## 1. Arkitektura

| Osagaia | Xehetasunak |
|---|---|
| Web zerbitzaria | Apache2 · `000-default.conf` (80 → HTTPS birbideratzea) · `default-ssl.conf` (443) |
| CMS | WordPress · Astra gaia · `wordpress` datu-basea `db01`-en (192.168.10.3) |
| Pertsonalizazioa | `wp-content/plugins/biohealth-intranet/` plugin propioa |
| Datu-baseak | MariaDB `biohealth_db` (prozedurak) eta MongoDB `biohealth_nosql` (sentsoreak), biak 192.168.10.3-n |
| Autentifikazioa | Active Directory (LDAP, DC01 192.168.10.100) + MariaDB (`sp_login`) |
| Laguntza-zerbitzua | GLPI · `https://intranet.biohealth.local/glpi` |

WordPress-ek **ez du datu-baseko kredentzial berak erabiltzen intranetaren datuetarako**: pluginak `intra_user` erabiltzailearekin konektatzen da `biohealth_db`-ra, eta erabiltzaile horrek prozedurak exekutatu eta ikuspegiak irakurri baino ezin du egin (ikus [DBKSA](../01_DBKSA/)).

## 2. Datu-fluxuaren diagrama

```text
 Langilea (nabigatzailea)
        │  HTTPS
        ▼
 ┌──────────────────────────────────────────┐
 │ intranet.biohealth.local (192.168.10.4)  │
 │ Apache2 + WordPress + biohealth-intranet │
 └───────┬──────────────┬──────────────┬────┘
         │ 1. Login     │ 2. Iruzkinak │ 3. Sentsoreak
         ▼              ▼              ▼
 ┌──────────────┐ ┌──────────────┐ ┌──────────────────┐
 │ LDAP / AD    │ │ MariaDB      │ │ MongoDB          │
 │ DC01 .10.100 │ │ biohealth_db │ │ biohealth_nosql  │
 │ ldap_bind()  │ │ (10.3)       │ │ (10.3)           │
 └──────┬───────┘ └──────┬───────┘ └────────▲─────────┘
        │ huts eginez    │ triggerrak       │ pymongo
        ▼                ▼                  │
 MariaDB: sp_login   historikoa      Python + WireGuard
 + password_verify()                        ▲
                                     Arduino (sentsoreak)
```

## 3. biohealth-intranet plugina

Fitxategia: `wp-content/plugins/biohealth-intranet/biohealth-intranet.php` (+ `css/estilo.css`).

| Zatia | Zer egiten du |
|---|---|
| Saioa | `session_start()`; erabiltzailea `$_SESSION['bh_user']`-en gordetzen da |
| Sarbide-kontrola | `template_redirect`: saiorik gabe, hasierako orrira (login) bidaltzen du |
| Menua | `wp_nav_menu_objects`: saioa hasi arte menuko estekak ezkutatzen ditu |
| `[bh_login]` | Login formularioa eta ongietorri-panela (GLPIrako esteka + *Saioa itxi*) |
| `[bh_iruzkinak]` | Iruzkinak argitaratu, zerrendatu eta kudeatu |
| `[bh_sentsorea]` | CPDko sentsoreen datuak MongoDBtik |

## 4. Login sistemak

Bi autentifikazio-sistema daude, bata bestearen ordezko gisa:

1. **Active Directory (LDAP)** — `ldap://192.168.10.100`, `ldap_bind($erab@biohealth.local, $pass)`. Domeinuko langileek beren erabiltzaile eta pasahitz berarekin sartzen dira.
2. **MariaDB (ordezko sistema)** — LDAPak huts egiten badu (DC itzalita, tokiko kontua…): `CALL sp_login(?)` → `password_verify($pass, $user['password_hash'])`.

```php
// A) LDAP
if (@ldap_bind($ldap, $erab . "@" . $dominio, $pass)) { $autentikatuta = true; }
// B) Ordezkoa: MariaDB + bcrypt
if (!$autentikatuta) {
    $stmt = $pdo->prepare("CALL sp_login(?)");
    $stmt->execute([$erab]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);
    if ($user && password_verify($pass, $user['password_hash'])) { $autentikatuta = true; }
}
```

## 5. Iruzkinak

- **Argitaratu:** saioa hasita duen langileak bakarrik → `CALL sp_gehitu_iruzkina(erabiltzailea, mezua)`.
- **Egilea ikusten da:** taulak *Erabiltzailea · Mezua · Data* erakusten ditu (`v_iruzkinak` ikuspegitik).
- **Estatistika:** *"Zure iruzkin kopurua: N"* → `SELECT fn_iruzkin_kopurua(?)`.
- **Kudeaketa-panela:** *Ezabatu* botoia → `CALL sp_ezabatu_iruzkina(id)`; triggerrak kopia bat gordetzen du `historikoa`-n.

### Ezabaketa seguruago egiteko proposamena

Gaur egun saioa hasita duen edozein langilek ikusten du *Ezabatu* botoia. Ekoizpenerako honako hau proposatzen da:

1. **Baimena egiaztatu zerbitzarian:** iruzkinaren egileak edo `admin` rolak bakarrik ezabatu ahal izatea (prozeduran: `DELETE ... WHERE id = p_id AND (erabiltzailea = p_user OR p_rol = 'admin')`).
2. **GET ordez POST + nonce:** `?bh_ezabatu=ID` esteka ordez, formulario bat `wp_nonce_field()` / `wp_verify_nonce()`-rekin (CSRF erasoen aurka).
3. **Ezabaketa logikoa:** `DELETE` ordez `ezabatuta = 1` eremua markatu (*soft delete*), eta erregistroa `historikoa`-n mantendu.
4. **Berrespena** interfazean (*"Ziur zaude?"*).

## 6. Sentsoreen panela (MongoDB)

`[bh_sentsorea]` shortcode-ak PHPko MongoDB driver ofiziala erabiltzen du (`MongoDB\Driver\Manager`), kanpo-liburutegirik gabe:

```php
$manager = new MongoDB\Driver\Manager("mongodb://192.168.10.3:27017");
// Eguneko batez bestekoa: $match (fecha_texto ^gaur) + $group (avg)
// Azken irakurketak: Query([], ['sort' => ['_id' => -1], 'limit' => N])
```

Panelak eguneko batez bestekoa (°C, %, dB, ur-maila) eta azken irakurketen taula erakusten ditu, egoerarekin (*Normala* / alerta).

## 7. Kanpo-liburutegirik gabe

Intranetak **ez du kanpoko baliabiderik kargatzen** (CDN, Google Fonts, emojiak…). Hau egiaztatzen da:

```php
add_filter('astra_enable_google_fonts', '__return_false');      // Astra-ren Google Fonts
wp_dequeue_style('astra-google-fonts');
remove_action('wp_head', 'print_emoji_detection_script', 7);     // WordPress emojiak
remove_action('wp_print_styles', 'print_emoji_styles');
add_filter('wp_resource_hints', ...);                            // fonts.googleapis.com / gstatic preconnect kendu
wp_enqueue_style('bh-estilo-local', plugin_dir_url(__FILE__).'css/estilo.css', [], filemtime(...)); // CSS lokala
```

```text
$ curl -sk https://intranet.biohealth.local/ | grep -cE "googleapis|gstatic"
0
```

## 8. Diseinu korporatiboa

Osasun-enpresa denez, **urdina eta berdea** erabiltzen dira (`css/estilo.css`):

| Elementua | Kolorea |
|---|---|
| Urdin nagusia | `#0b4f8a` |
| Urdin argia | `#1565c0` |
| Berde nagusia | `#178a5b` |
| Berde argia | `#22a86b` |

- Goiburua: urdinetik berdera doan gradientea; menua zuriz, uneko orria nabarmenduta.
- Atzealdea argia; edukia txartel zurietan (itzalarekin eta ezkerreko ertz berdearekin).
- Botoiak urdin-berde gradientez; *Ezabatu* / *Saioa itxi* gorriz.
- Tauletako goiburuak urdinez, errenkadak txandakatuta.
- Kontraste handiko modua (`.bh-box.high-contrast`) irisgarritasunerako.
- Sare sozialetako ikonoak ezkutatuta eta menuko elementu bikoiztua kenduta.
- CSSak `filemtime()` bertsioa du: aldaketa bakoitzean nabigatzaileak berriz kargatzen du (cacherik ez).

## 9. HTTPS eta URLak

- Ziurtagiria: `/etc/ssl/certs/intranet.crt`, **CA-pfsense**-k sinatua, SAN: `intranet.biohealth.local`, `192.168.10.4`.
- `wp-config.php`: `WP_HOME` eta `WP_SITEURL` → `https://intranet.biohealth.local`.
- `000-default.conf` (80): `https://intranet.biohealth.local`-era birbideratzen du (301), `/glpi` izan ezik (inbentario-agenteentzat).

```apache
<VirtualHost *:80>
    DocumentRoot /var/www/html
    ServerName intranet.biohealth.local
    RewriteEngine On
    RewriteCond %{REQUEST_URI} !^/glpi
    RewriteRule ^/(.*)$ https://intranet.biohealth.local/$1 [R=301,L]
</VirtualHost>
```

## 10. Babeskopiak (2 sistema)

### 10.1 1. sistema: script propioa + cron

`/usr/local/bin/backup_wordpress.sh`:

```bash
#!/bin/bash
FECHA=$(date +%Y-%m-%d_%H-%M)
DESTINO="/var/backups/wordpress"
# 1. WordPress-en fitxategiak (gaiak, pluginak, uploads), GLPI kanpo
tar -czf "$DESTINO/wp_files_$FECHA.tar.gz" -C /var/www/html --exclude="glpi" .
# 2. WordPress-en datu-basea db01-etik (192.168.10.3)
mysqldump -h 192.168.10.3 -u admin_bio -p'********' wordpress > "$DESTINO/wp_db_$FECHA.sql"
# 3. Azken 7 egunetako kopiak bakarrik mantendu
find "$DESTINO" -type f -mtime +7 -delete
```

Programazioa (`crontab -e`, root). Zerbitzariak eskola-orduetan bakarrik daude piztuta (IsardVDI), beraz astegunetan 13:30ean exekutatzen da (12:30 UTC):

```cron
30 12 * * 1-5 /usr/local/bin/backup_wordpress.sh >> /var/log/backup_wordpress.log 2>&1
```

**Leheneratzea:**

```bash
tar -xzf /var/backups/wordpress/wp_files_<DATA>.tar.gz -C /var/www/html
mysql -h 192.168.10.3 -u admin_bio -p wordpress < /var/backups/wordpress/wp_db_<DATA>.sql
```

### 10.2 2. sistema: UpdraftPlus plugina

- **UpdraftPlus 1.26.17** instalatuta eta aktibatuta (WP-CLI bidez).
- Kopia osoa egiten du bost zatitan: `db.gz`, `plugins.zip`, `themes.zip`, `uploads.zip`, `others.zip` → `wp-content/updraft/`.
- Leheneratzea WordPress-en paneletik: *Ezarpenak → UpdraftPlus → Leheneratu*.
- **Segurtasuna:** kopiak ezin dira webetik deskargatu. Apache-k `.htaccess` fitxategiak ez dituenez aplikatzen, konfigurazio-fitxategi bat gehitu da:

```apache
# /etc/apache2/conf-available/updraft-deny.conf  (a2enconf updraft-deny)
<Directory /var/www/html/wp-content/updraft>
    Require all denied
</Directory>
```

```text
$ curl -sk -o /dev/null -w "%{http_code}" https://intranet.biohealth.local/wp-content/updraft/backup_..._db.gz
403
```

| | 1. sistema (scripta) | 2. sistema (UpdraftPlus) |
|---|---|---|
| Mota | `tar` + `mysqldump` | WordPress plugina |
| Kokapena | `/var/backups/wordpress/` | `wp-content/updraft/` (webetik babestuta) |
| Programazioa | cron (astegunak 13:30) | eskuz / plugineko programazioa |
| Leheneratzea | komando-lerroa | WordPress panela |

## 11. GLPI integrazioa

- Intranetaren ongietorri-paneleko *GLPI Ticketing-era sartu* botoiak eta menuak `https://intranet.biohealth.local/glpi`-ra eramaten dute.
- GLPIren LDAP direktorioa DC berrira eguneratu da: `192.168.10.1` → **`192.168.10.100`** (`biohealth.local`, 389 ataka).
- Inbentarioa eguneratuta: `db01`, `www-dmz`, `DC01`, bezeroak (LAN/DMZ) eta `fw01` (pfSense, sare-gailu gisa).
- Proba-txartela: **#3** *"db01 - Sentsoreen datuak ez dira eguneratzen intranetean"* (Gertakaria).

## 12. Egiaztapenak

```text
$ curl -s  -o /dev/null -w "%{http_code} %{redirect_url}" http://intranet.biohealth.local/
301 https://intranet.biohealth.local/
$ curl -sk -o /dev/null -w "%{http_code}" https://intranet.biohealth.local/
200
$ curl -sk -o /dev/null -w "%{http_code}" https://intranet.biohealth.local/glpi/
200
$ php -l wp-content/plugins/biohealth-intranet/biohealth-intranet.php
No syntax errors detected
```

## 13. Hobekuntzak

- Iruzkinen ezabaketa: baimen-egiaztapena, nonce eta *soft delete* (ikus 5. atala).
- Babeskopien kopia bat beste makina batera bidali (adib. `rsync` bidez `db01`-era), hondamendien aurka.
- PHP 7.4 eguneratu (jada ez du euskarririk) eta GLPIren abisuak konpondu (`session.cookie_secure`, `install/install.php` ezabatu).
