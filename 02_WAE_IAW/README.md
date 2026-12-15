# 02 · WAE / IAW — Web aplikazioen ezarpena

**Arduraduna:** Alex Marquez · **Zerbitzaria:** `intranet` (UbuntuServer2Erronka) · **IPa:** 192.168.10.4 · **URLa:** `https://intranet.biohealth.local`

| Osagaia | Bertsioa |
|---|---|
| Sistema eragilea | Ubuntu Server 20.04.3 LTS |
| Web zerbitzaria | Apache/2.4.41 (Ubuntu) |
| PHP | 7.4.3 |
| CMS | WordPress 7.1.3 · Astra gaia |
| Laguntza-zerbitzua | GLPI 10.0.12 |
| Babeskopiak | Script propioa (cron) + UpdraftPlus 1.26.17 |

[⬅ Hasierara itzuli](../)

---

## Aurkibidea

1. [Sarrera eta eskakizunak](#1-sarrera-eta-eskakizunak)
2. [Arkitektura](#2-arkitektura)
3. [Datu-fluxuaren diagrama](#3-datu-fluxuaren-diagrama)
4. [biohealth-intranet plugina: egitura](#4-biohealth-intranet-plugina-egitura)
5. [Login sistemak](#5-login-sistemak)
6. [Iruzkinak](#6-iruzkinak)
7. [Sentsoreen panela (MongoDB)](#7-sentsoreen-panela-mongodb)
8. [Sarbide-kontrola eta menua](#8-sarbide-kontrola-eta-menua)
9. [Kanpo-liburutegirik gabe](#9-kanpo-liburutegirik-gabe)
10. [Diseinu korporatiboa (CSS)](#10-diseinu-korporatiboa-css)
11. [WordPress orriak](#11-wordpress-orriak)
12. [HTTPS eta Apache](#12-https-eta-apache)
13. [Babeskopiak (2 sistema)](#13-babeskopiak-2-sistema)
14. [GLPI integrazioa](#14-glpi-integrazioa)
15. [Egiaztapenak](#15-egiaztapenak)
16. [Hobekuntzak](#16-hobekuntzak)
17. [Eranskinak: kode osoa](#17-eranskinak-kode-osoa)

---

## 1. Sarrera eta eskakizunak

BioHealth-eko langileentzako **intraneta** WordPress-en gainean eraiki da, baina negozio-logika guztia **plugin propio batean** dago (`biohealth-intranet`), WordPress-en eta gaiaren eguneraketetatik independente izateko.

| Eskakizuna | Nola betetzen da |
|---|---|
| Login segurua | LDAP (Active Directory) + MariaDB ordezkoa `password_verify()`-rekin |
| Saiorik gabe ezin da ezer ikusi | `template_redirect` + menuaren iragazkia |
| Iruzkinak: egilea ikusi, argitaratu, ezabatu | `[bh_iruzkinak]` shortcode-a, prozedura eta ikuspegien bidez |
| Datu-basearekiko integrazioa | PDO + prozedurak / funtzioak / ikuspegiak (`biohealth_db`) |
| Sentsoreak denbora errealean | `[bh_sentsorea]` + MongoDB driver ofiziala |
| Kanpo-mendekotasunik ez | Google Fonts, emojiak eta *preconnect* kenduta; CSS lokala |
| Diseinu korporatiboa | Urdina + berdea, `css/estilo.css` |
| Babeskopiak | 2 sistema: script + cron, eta UpdraftPlus |
| HTTPS | CA-pfsense ziurtagiria, 80 → 443 birbideratzea |

## 2. Arkitektura

```text
/var/www/html/                         ← WordPress (DocumentRoot)
├── wp-config.php                      ← WP_HOME / WP_SITEURL = https://intranet.biohealth.local
├── wp-content/
│   ├── plugins/
│   │   ├── biohealth-intranet/
│   │   │   ├── biohealth-intranet.php ← plugin propioa (270 lerro)
│   │   │   └── css/estilo.css         ← diseinu korporatiboa
│   │   └── updraftplus/               ← 2. babeskopia-sistema
│   ├── themes/astra/
│   └── updraft/                       ← UpdraftPlus-en kopiak (webetik blokeatuta)
└── glpi/                              ← GLPI 10.0.12
/usr/local/bin/backup_wordpress.sh     ← 1. babeskopia-sistema
/var/backups/wordpress/                ← scriptaren kopiak
```

| Konexioa | Helburua | Protokoloa |
|---|---|---|
| Plugina → `biohealth_db` | 192.168.10.3:3306 | MySQL (PDO), `intra_user` |
| WordPress → `wordpress` | 192.168.10.3:3306 | MySQL, `admin_bio` |
| Plugina → MongoDB | 192.168.10.3:27017 | MongoDB driver |
| Plugina → Active Directory | 192.168.10.100:389 | LDAP v3 |
| Nabigatzailea → intraneta | 192.168.10.4:443 | HTTPS |

## 3. Datu-fluxuaren diagrama

```text
 Langilea (nabigatzailea)
        │  HTTPS (443)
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

| # | Fluxua | Norabidea | Datuak |
|---|---|---|---|
| 1 | Login | Nabigatzailea → plugina → AD (edo MariaDB) | Erabiltzailea + pasahitza (HTTPS bidez) |
| 2 | Iruzkina argitaratu | Plugina → `sp_gehitu_iruzkina` | Egilea (saiotik) + mezua |
| 3 | Iruzkinak irakurri | `v_iruzkinak` + `fn_iruzkin_kopurua` → plugina | Zerrenda + kopurua |
| 4 | Iruzkina ezabatu | Plugina → `sp_ezabatu_iruzkina` → triggerra → `historikoa` | ID-a |
| 5 | Sentsoreak idatzi | Arduino → Python → MongoDB | Tenperatura, hezetasuna, dB, ura |
| 6 | Sentsoreak irakurri | MongoDB → plugina | Batez bestekoak + azken 10 irakurketak |

## 4. biohealth-intranet plugina: egitura

Fitxategia: `wp-content/plugins/biohealth-intranet/biohealth-intranet.php`

| Lerroak | Atala | Zer egiten du |
|---|---|---|
| 1-9 | Goiburua | Pluginaren metadatuak eta `ABSPATH` babesa |
| 11-26 | 0. atala | Kanpo-mendekotasunak blokeatu (Google Fonts, emojiak, *preconnect*) |
| 28-35 | 1. atala | PHP saioa hasi eta CSS lokala kargatu |
| 37-52 | 1B. atala | Menua ezkutatu eta orriak babestu saiorik gabe |
| 54-63 | 2. atala | `bh_get_db()`: PDO konexioa `biohealth_db`-ra |
| 65-142 | 3. atala | `[bh_login]`: login formularioa, LDAP + MariaDB, ongietorri-panela |
| 144-190 | 4. atala | `[bh_iruzkinak]`: argitaratu, zerrendatu, ezabatu |
| 192-270 | 5. atala | `[bh_sentsorea]`: MongoDB batez bestekoak eta irakurketak |

### 4.1 Goiburua

```php
<?php
/*
Plugin Name: BioHealth Intranet & Sensor
Description: Conecta WordPress con biohealth_db (192.168.10.3) mediante vistas, funciones y procedimientos almacenados.
Version: 1.0
Author: BioHealth Taldea
*/

if (!defined('ABSPATH')) exit;
```

`if (!defined('ABSPATH')) exit;` lerroak fitxategia zuzenean (`/wp-content/plugins/.../biohealth-intranet.php`) exekutatzea eragozten du: WordPress-etik kanpo kargatzen bada, ez du ezer egiten.

### 4.2 Datu-basearekiko konexioa

```php
// 2. Conexión PDO a biohealth_db en 192.168.10.3
function bh_get_db() {
    $host = '192.168.10.3';
    $db   = 'biohealth_db';
    $user = 'intra_user';
    $pass = '********';   // (dokumentazio publikoan ezkutatuta)
    return new PDO("mysql:host=$host;dbname=$db;charset=utf8mb4", $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION
    ]);
}
```

- `charset=utf8mb4`: datu-basearen karaktere-multzo bera.
- `PDO::ERRMODE_EXCEPTION`: errore guztiak salbuespen gisa jaurtitzen dira eta `try/catch` batekin kudeatzen dira (erabiltzaileari mezu argia).
- Erabiltzailea `intra_user` da: **prozedurak exekutatu eta ikuspegiak irakurri baino ezin du egin** (ikus [DBKSA · 10](../01_DBKSA/#10-erabiltzaileak-rolak-eta-baimenak)).

## 5. Login sistemak

Intranetak **bi autentifikazio-sistema** ditu, bata bestearen ordezko (*fallback*) gisa:

| Ordena | Sistema | Nori | Nola |
|---|---|---|---|
| 1 | **Active Directory (LDAP)** | Domeinuko langileak | `ldap_bind(erabiltzailea@biohealth.local, pasahitza)` 192.168.10.100-n |
| 2 | **MariaDB** | Tokiko kontuak (`admin`…) edo DC eskuragarri ez dagoenean | `CALL sp_login(?)` + `password_verify()` (bcrypt) |

### 5.1 Kodea: `[bh_login]` shortcode-a

```php
// 3. SHORTCODE [bh_login] -> Login con contraseña encriptada y enlace a GLPI
add_shortcode('bh_login', function() {
    try {
        $pdo = bh_get_db();
    } catch (PDOException $e) {
        return "<div class='bh-box'><p style='color:red;'>Errorea datu-basearekin konektatzean: " . htmlspecialchars($e->getMessage()) . "</p></div>";
    }

    $error = '';

    if (isset($_GET['bh_logout'])) {
        unset($_SESSION['bh_user']);
        return "<div class='bh-box'><p>Saioa itxi duzu. <a href='?' class='bh-btn'>Berriz sartu</a></p></div>";
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['bh_login_submit'])) {
        $erab = trim($_POST['username']);
        $pass = $_POST['password'];
        $autentikatuta = false;

        // A) Intentar autenticar primero contra LDAP / Active Directory del dominio
        $ldap_host = "ldap://192.168.10.100"; // <-- PON AQUÍ LA IP DE TU CONTROLADOR DE DOMINIO
        $dominio   = "biohealth.local";     // <-- PON AQUÍ TU DOMINIO (ej. biohealth.local)

        if (function_exists('ldap_connect')) {
            $ldap = @ldap_connect($ldap_host);
            if ($ldap) {
                ldap_set_option($ldap, LDAP_OPT_PROTOCOL_VERSION, 3);
                ldap_set_option($ldap, LDAP_OPT_REFERRALS, 0);
                if (@ldap_bind($ldap, $erab . "@" . $dominio, $pass)) {
                    $autentikatuta = true;
                }
                @ldap_unbind($ldap);
            }
        }

        // B) Respaldo: validar contra sp_login en MariaDB (admin / usuarios locales)
        if (!$autentikatuta) {
            $stmt = $pdo->prepare("CALL sp_login(?)");
            $stmt->execute([$erab]);
            $user = $stmt->fetch(PDO::FETCH_ASSOC);
            $stmt->closeCursor();

            if ($user && password_verify($pass, $user['password_hash'])) {
                $autentikatuta = true;
            }
        }

        if ($autentikatuta) {
            $_SESSION['bh_user'] = $erab;
            echo "<script>window.location.href=window.location.href;</script>";
            exit;
        } else {
            $error = "<p style='color:#c62828; font-weight:bold;'>Erabiltzailea edo pasahitza okerra da.</p>";
        }
    }

    if (isset($_SESSION['bh_user'])) {
        return "<div class='bh-box' id='bh-main-box'>
                    <h3>Ongi etorri, " . htmlspecialchars($_SESSION['bh_user']) . "!</h3>
                    <p>Barne-sarea eta zerbitzuetarako sarbide zuzena:</p>
                    <a href='/glpi' target='_blank' class='bh-btn'>GLPI Ticketing-era sartu</a>
                    <a href='?bh_logout=1' class='bh-btn bh-btn-danger'>Saioa itxi</a>
                </div>";
    }

    return "<div class='bh-box' style='max-width:420px;'>
        <h3>BioHealth Intranet - Saioa Hasi</h3>
        $error
        <form method='POST'>
            <label>Erabiltzailea:</label>
            <input type='text' name='username' class='bh-input' required>
            <label>Pasahitza:</label>
            <input type='password' name='password' class='bh-input' required>
            <button type='submit' name='bh_login_submit' class='bh-btn' style='width:100%;'>Sartu</button>
        </form>
    </div>";
});
```

### 5.2 Azalpena urratsez urrats

1. **Konexioa:** `bh_get_db()`; huts eginez gero, errore-mezua `htmlspecialchars()`-ekin (XSS saihesteko).
2. **Saioa itxi:** `?bh_logout=1` → `unset($_SESSION['bh_user'])`.
3. **Formularioa bidali** (`POST` + `bh_login_submit`):
   - **A) LDAP:** `ldap_connect("ldap://192.168.10.100")`, LDAP v3 protokoloa, *referral*-ik gabe (Active Directory-rekin beharrezkoa). `ldap_bind()`-ek UPN formatua erabiltzen du: `erabiltzailea@biohealth.local`. Bind-ak arrakasta badu, kredentzialak zuzenak dira.
   - **B) MariaDB:** LDAPak huts egin badu, `CALL sp_login(?)` erabiltzailearen hash-a lortzeko eta `password_verify()` PHPn. Pasahitza ez da inoiz datu-basera bidaltzen.
4. **Arrakasta:** `$_SESSION['bh_user'] = $erab;` eta orria berriz kargatu.
5. **Porrota:** *"Erabiltzailea edo pasahitza okerra da."* mezu generikoa (ez da esaten zein den okerra, erabiltzaileak asmatzea zailtzeko).
6. **Saioa hasita:** ongietorri-panela, GLPIrako botoia eta *Saioa itxi*.

### 5.3 Segurtasun-neurriak

| Neurria | Kodea |
|---|---|
| Pasahitzak hash gisa | `password_verify($pass, $user['password_hash'])` |
| SQL injekzioa | `$pdo->prepare("CALL sp_login(?)")` |
| XSS | `htmlspecialchars($_SESSION['bh_user'])` |
| Errore-mezu generikoa | *"Erabiltzailea edo pasahitza okerra da."* |
| Kredentzialak zifratuta | HTTPS (12. atala) |
| LDAP erroreak ezkutatuta | `@ldap_connect`, `@ldap_bind` |

## 6. Iruzkinak

### 6.1 Kodea: `[bh_iruzkinak]` shortcode-a

```php
// 4. SHORTCODE [bh_iruzkinak] -> Comentarios (Vista + Función + Procedimientos)
add_shortcode('bh_iruzkinak', function() {
    if (!isset($_SESSION['bh_user'])) {
        return "<div class='bh-box'><p>Mesedez, hasi saioa iruzkinak ikusteko eta idazteko.</p></div>";
    }

    $pdo = bh_get_db();

    if ($_SERVER['REQUEST_METHOD'] === 'POST' && !empty($_POST['bh_mezua'])) {
        $stmt = $pdo->prepare("CALL sp_gehitu_iruzkina(?, ?)");
        $stmt->execute([$_SESSION['bh_user'], $_POST['bh_mezua']]);
        $stmt->closeCursor();
    }

    if (isset($_GET['bh_ezabatu'])) {
        $stmt = $pdo->prepare("CALL sp_ezabatu_iruzkina(?)");
        $stmt->execute([(int)$_GET['bh_ezabatu']]);
        $stmt->closeCursor();
    }

    // Consulta usando la VISTA v_iruzkinak y la FUNCIÓN fn_iruzkin_kopurua
    $iruzkinak = $pdo->query("SELECT id, erabiltzailea, mezua, data FROM v_iruzkinak")->fetchAll(PDO::FETCH_ASSOC);
    $stmt_kop = $pdo->prepare("SELECT fn_iruzkin_kopurua(?)");
    $stmt_kop->execute([$_SESSION['bh_user']]);
    $kop = $stmt_kop->fetchColumn();

    $html = "<div class='bh-box'>
        <h3>Langileen Iruzkinak (Zure iruzkin kopurua: $kop)</h3>
        <form method='POST'>
            <textarea name='bh_mezua' rows='3' class='bh-textarea' placeholder='Idatzi zure iruzkina hemen...' required></textarea>
            <button type='submit' class='bh-btn'>Argitaratu</button>
        </form>
        <hr>
        <h4>Iruzkinen Kudeaketa Panela</h4>
        <table class='bh-table'>
            <tr><th>Erabiltzailea</th><th>Mezua</th><th>Data</th><th>Kudeaketa</th></tr>";

    foreach ($iruzkinak as $i) {
        $html .= "<tr>
            <td>" . htmlspecialchars($i['erabiltzailea']) . "</td>
            <td>" . nl2br(htmlspecialchars($i['mezua'])) . "</td>
            <td>{$i['data']}</td>
            <td><a href='?bh_ezabatu={$i['id']}' class='bh-btn bh-btn-danger' style='padding:5px 10px;'>Ezabatu</a></td>
        </tr>";
    }
    return $html . "</table></div>";
});
```

### 6.2 Funtzionalitateak

| Funtzionalitatea | Inplementazioa |
|---|---|
| Saioa hasita dutenek bakarrik | `if (!isset($_SESSION['bh_user']))` → mezua |
| Argitaratu | `POST bh_mezua` → `CALL sp_gehitu_iruzkina(saioko_erabiltzailea, mezua)` |
| **Egilea ikusten da** | Taulako *Erabiltzailea* zutabea (`v_iruzkinak.erabiltzailea`) |
| Egilea ezin da faltsutu | Egilea **saiotik** hartzen da, ez formulariotik |
| Kopurua | `SELECT fn_iruzkin_kopurua(?)` → izenburuan |
| Zerrenda | `SELECT … FROM v_iruzkinak` (berrienetik hasita) |
| Ezabatu (kudeaketa-panela) | `?bh_ezabatu=ID` → `(int)` bihurketa → `CALL sp_ezabatu_iruzkina(?)` |
| Auditoria | `tr_iruzkinak_delete` triggerrak `historikoa`-n gordetzen du |
| XSS babesa | `htmlspecialchars()` + `nl2br()` mezuan eta egilean |

### 6.3 Ezabaketa seguruago egiteko proposamena

Gaur egun saioa hasita duen edozein langilek ikusten du *Ezabatu* botoia, eta ezabaketa `GET` eskaera bat da. Ekoizpen-ingurune baterako:

1. **Baimena zerbitzarian egiaztatu** — iruzkinaren egileak edo `admin` rolak bakarrik:

   ```sql
   DELIMITER ;;
   CREATE PROCEDURE sp_ezabatu_iruzkina_seguru(IN p_id INT, IN p_user VARCHAR(50), IN p_rol VARCHAR(20))
   BEGIN
       DELETE FROM iruzkinak
       WHERE id = p_id AND (erabiltzailea = p_user OR p_rol = 'admin');
       SELECT ROW_COUNT() AS ezabatuak;
   END ;;
   DELIMITER ;
   ```

2. **`GET` ordez `POST` + nonce** (CSRF erasoen aurka):

   ```php
   // Formularioan
   <form method='POST'>
     <?php wp_nonce_field('bh_ezabatu_' . $i['id'], 'bh_nonce'); ?>
     <input type='hidden' name='bh_ezabatu' value='<?= (int)$i['id'] ?>'>
     <button class='bh-btn bh-btn-danger' onclick="return confirm('Ziur zaude?')">Ezabatu</button>
   </form>

   // Prozesatzean
   if (isset($_POST['bh_ezabatu']) && wp_verify_nonce($_POST['bh_nonce'], 'bh_ezabatu_' . (int)$_POST['bh_ezabatu'])) { … }
   ```

3. **Ezabaketa logikoa (*soft delete*):** `ALTER TABLE iruzkinak ADD ezabatuta TINYINT(1) DEFAULT 0;` eta `DELETE` ordez `UPDATE … SET ezabatuta = 1` (ikuspegiak `WHERE ezabatuta = 0` iragaziko luke). Datua berreskuragarria da eta triggerrak aldaketa erregistratzen du.
4. **Botoia ezkutatu** egilea edo administratzailea ez denarentzat.

## 7. Sentsoreen panela (MongoDB)

### 7.1 Kodea: `[bh_sentsorea]` shortcode-a

```php
// 5. SHORTCODE [bh_sentsorea] -> Media del día + Lecturas en tiempo real (MongoDB)
add_shortcode('bh_sentsorea', function() {
    if (!isset($_SESSION['bh_user'])) return "";

    try {
        $manager = new MongoDB\Driver\Manager("mongodb://192.168.10.3:27017");

        // A) Calcular la media del día actual (ej. "2026-11-26")
        $egunActual = date('Y-m-d');
        $cmd = new MongoDB\Driver\Command([
            'aggregate' => 'lecturas_sensores',
            'pipeline'  => [
                ['$match' => ['fecha_texto' => new MongoDB\BSON\Regex("^$egunActual")]],
                ['$group' => [
                    '_id'      => null,
                    'avg_temp' => ['$avg' => '$temperatura'],
                    'avg_hum'  => ['$avg' => '$humedad'],
                    'avg_db'   => ['$avg' => '$db_aprox'],
                    'avg_agua' => ['$avg' => '$nivel_agua']
                ]]
            ],
            'cursor' => new stdClass(),
        ]);
        $aggCursor = $manager->executeCommand('biohealth_nosql', $cmd);
        $stats = current($aggCursor->toArray());

        $mTemp = $stats ? number_format($stats->avg_temp, 2) : '-';
        $mHum  = $stats ? number_format($stats->avg_hum, 2)  : '-';
        $mDb   = $stats ? number_format($stats->avg_db, 1)   : '-';
        $mAgua = $stats ? number_format($stats->avg_agua, 0) : '-';

        // B) Últimas 10 lecturas en tiempo real
        $query = new MongoDB\Driver\Query([], [
            'sort'  => ['fecha' => -1],
            'limit' => 10
        ]);
        $cursor = $manager->executeQuery('biohealth_nosql.lecturas_sensores', $query);

        $html = "<div class='bh-box'>
            <h3>CPD Sentsorea (MongoDB - Zuzenean)</h3>
            <div style='background:#f1f5f9; border-left:4px solid #0f5c4c; padding:10px 14px; margin-bottom:14px; border-radius:4px; font-size:0.95em;'>
                <strong>Eguneko batez bestekoa ({$egunActual}):</strong> &nbsp;
                🌡️ {$mTemp} °C &nbsp;|&nbsp; 💧 {$mHum} % &nbsp;|&nbsp; 🔊 {$mDb} dB &nbsp;|&nbsp; 🌊 {$mAgua} %
            </div>
            <table class='bh-table'>
                <tr>
                    <th>Data</th>
                    <th>Tenperatura (°C)</th>
                    <th>Hezetasuna (%)</th>
                    <th>Zarata (dB)</th>
                    <th>Ur-maila</th>
                    <th>Egoera</th>
                </tr>";

        foreach ($cursor as $doc) {
            $temp    = floatval($doc->temperatura ?? 0);
            $hum     = floatval($doc->humedad ?? 0);
            $db      = floatval($doc->db_aprox ?? 0);
            $agua    = floatval($doc->nivel_agua ?? 0);
            $aguaRaw = intval($doc->agua_raw ?? 0);
            $data    = esc_html($doc->fecha_texto ?? '-');

            $egoera = ($temp > 28.0 || $hum > 70.0 || $db > 75.0 || $agua > 80.0) ? 'Alerta' : 'Normala';

            $html .= "<tr>
                <td>{$data}</td>
                <td>" . number_format($temp, 2) . " °C</td>
                <td>" . number_format($hum, 2) . " %</td>
                <td>" . number_format($db, 1) . " dB</td>
                <td>" . number_format($agua, 0) . " % (raw: {$aguaRaw})</td>
                <td><strong>{$egoera}</strong></td>
            </tr>";
        }

        return $html . "</table></div>";
    } catch (Exception $e) {
        return "<div class='bh-box'><p>Errorea MongoDB-rekin konektatzean: " . esc_html($e->getMessage()) . "</p></div>";
    }
});
```

### 7.2 Azalpena

| Zatia | Azalpena |
|---|---|
| `MongoDB\Driver\Manager` | PHPren MongoDB hedapen ofiziala (`php-mongodb`), Composer edo kanpo-liburutegirik gabe |
| A) Agregazioa | `$match` gaurko egunarekin (`fecha_texto` `^YYYY-MM-DD` regex) + `$group` batez bestekoekin (`$avg`) |
| `number_format()` | Balioak formateatu (2 hamartar °C/%, 1 dB) |
| B) Kontsulta | Azken 10 dokumentuak `fecha` beheranzko ordenan |
| `?? 0` | Eremu bat falta bada, 0 (eskema malgua) |
| Egoera | `Alerta` baldin T > 28 °C, H > 70 %, zarata > 75 dB edo ura > 80 %; bestela `Normala` |
| `esc_html()` | WordPress-en ihes-funtzioa (XSS) |
| `try/catch` | MongoDB eskuragarri ez badago, errore-mezua (orriak funtzionatzen jarraitzen du) |

### 7.3 Alerta-atalaseak

| Neurria | Atalasea | Arrazoia |
|---|---|---|
| Tenperatura | > 28 °C | CPDko ekipoen gehiegizko beroa |
| Hezetasuna | > 70 % | Kondentsazio-arriskua |
| Zarata | > 75 dB | Haizagailuen akatsa / alarma |
| Ur-maila | > 80 % | Ur-ihesa |

## 8. Sarbide-kontrola eta menua

```php
// 1. Iniciar sesión PHP y cargar CSS local sin dependencias externas
add_action('init', function() {
    if (!session_id()) session_start();
});

add_action('wp_enqueue_scripts', function() {
    wp_enqueue_style('bh-estilo-local', plugin_dir_url(__FILE__) . 'css/estilo.css', array(), filemtime(__DIR__ . '/css/estilo.css'));
});

// 1B. Ocultar el menú y bloquear el resto de páginas si no hay sesión iniciada
add_filter('wp_nav_menu_objects', function($items) {
    if (!isset($_SESSION['bh_user'])) {
        return array_filter($items, function($item) {
            return stripos($item->title, 'Intranet') !== false;
        });
    }
    return $items;
});

add_action('template_redirect', function() {
    if (!isset($_SESSION['bh_user']) && !is_front_page() && !is_admin()) {
        wp_redirect(home_url('/'));
        exit;
    }
});
```

| Hook-a | Funtzioa |
|---|---|
| `init` | `session_start()` saiorik ez badago |
| `wp_enqueue_scripts` | CSS lokala kargatu, `filemtime()` bertsioarekin (aldaketa bakoitzean cachea berritzen da) |
| `wp_nav_menu_objects` | Saiorik gabe, menuan *Intranet* duten elementuak bakarrik erakutsi |
| `template_redirect` | Saiorik gabe eta hasierako orria ez bada → hasierara (login) birbideratu. `is_admin()`-ek wp-admin salbuesten du |

## 9. Kanpo-liburutegirik gabe

```php
// 0. Bloquear todas las dependencias externas (Google Fonts y emojis de WP)
add_filter('astra_enable_google_fonts', '__return_false');
add_action('wp_enqueue_scripts', function() {
    wp_dequeue_style('astra-google-fonts');
    wp_deregister_style('astra-google-fonts');
}, 99);
remove_action('wp_head', 'print_emoji_detection_script', 7);
remove_action('wp_print_styles', 'print_emoji_styles');
// 0b. Google Fonts-en preconnect estekak kendu (Astra-k gehitzen ditu)
add_filter('wp_resource_hints', function ($urls, $relation) {
    if ($relation !== 'preconnect') { return $urls; }
    return array_values(array_filter($urls, function ($u) {
        $h = is_array($u) ? ($u['href'] ?? '') : $u;
        return strpos($h, 'fonts.googleapis.com') === false && strpos($h, 'fonts.gstatic.com') === false;
    }));
}, 99, 2);
```

| Kendutakoa | Nola |
|---|---|
| Astra-ren Google Fonts | `astra_enable_google_fonts` → `false` + `wp_dequeue_style` / `wp_deregister_style` |
| WordPress emojiak (`s.w.org`) | `remove_action('wp_head', 'print_emoji_detection_script', 7)` |
| `fonts.googleapis.com` / `fonts.gstatic.com` *preconnect* | `wp_resource_hints` iragazkia (lehentasuna 99) |
| CDNak / jQuery kanpokoa | Ez da erabiltzen; CSS lokala bakarrik |

Egiaztapena:

```text
$ curl -sk https://intranet.biohealth.local/ | grep -cE "googleapis|gstatic"
0
```

## 10. Diseinu korporatiboa (CSS)

Osasun-enpresa denez, **urdina** (konfiantza, profesionaltasuna) eta **berdea** (osasuna) erabiltzen dira.

| Aldagaia | Kolorea | Erabilera |
|---|---|---|
| `--bh-blue` | `#0b4f8a` | Goiburua, izenburuak, tauletako goiburuak |
| `--bh-blue2` | `#1565c0` | Estekak, botoien gradientea |
| `--bh-green` | `#178a5b` | Txartelen ertza, botoien gradientea |
| `--bh-green2` | `#22a86b` | Goiburuaren azpiko marra, xehetasunak |
| `--bh-ink` | `#1f2d3d` | Testua |
| Gorria | `#c62828` | *Ezabatu*, *Saioa itxi* |

### 10.1 Oinarrizko osagaiak

```css
.bh-box {
    background: #ffffff;
    border: 1px solid #d9e2ec;
    border-left: 5px solid #00695c;
    border-radius: 6px;
    padding: 20px;
    margin: 15px 0;
    font-family: Arial, sans-serif;
}
.bh-box.high-contrast {
    background: #000000 !important;
    color: #ffff00 !important;
    border-color: #ffff00 !important;
}
.bh-input, .bh-textarea {
    width: 100%;
    padding: 10px;
    margin: 8px 0 15px 0;
    border: 1px solid #bcccdc;
    border-radius: 4px;
    box-sizing: border-box;
}
.bh-btn {
    background-color: #00695c;
    color: #ffffff;
    border: none;
    padding: 10px 18px;
    border-radius: 4px;
    cursor: pointer;
    font-weight: bold;
    text-decoration: none;
    display: inline-block;
}
.bh-btn:hover { background-color: #004d40; }
.bh-btn-danger { background-color: #c62828; }
.bh-table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 15px;
}
.bh-table th, .bh-table td {
    border: 1px solid #d9e2ec;
    padding: 10px;
    text-align: left;
}
.bh-table th { background-color: #f0f4f8; }
```

### 10.2 Diseinu korporatiboa (Astra gainean)

```css

/* ===== BioHealth diseinu korporatiboa (berdea + urdina, osasuna) ===== */
:root{--bh-blue:#0b4f8a;--bh-blue2:#1565c0;--bh-green:#178a5b;--bh-green2:#22a86b;--bh-ink:#1f2d3d;--bh-muted:#5b6b7b;--bh-line:#dbe6ef}
body,.site,#content,.site-content,.ast-plain-container,.ast-separate-container,.ast-container,#primary,.entry-content,article.page,.ast-article-single{background:transparent !important}
body{background:linear-gradient(180deg,#eef5fb 0%,#f2f8f4 100%) fixed !important;color:var(--bh-ink) !important;font-family:"Segoe UI",Roboto,Helvetica,Arial,sans-serif !important}
.ast-primary-header-bar,.main-header-bar,.site-header,.ast-main-header-wrap{background:linear-gradient(90deg,var(--bh-blue) 0%,#13706f 60%,var(--bh-green) 100%) !important;border-bottom:3px solid var(--bh-green2) !important;box-shadow:0 3px 14px rgba(11,79,138,.25)}
.main-header-menu .menu-link,.ast-builder-menu .menu-item>.menu-link{color:#fff !important;font-weight:600 !important;border-radius:8px;padding:8px 14px !important;transition:background .2s}
.main-header-menu .menu-item:hover>.menu-link{background:rgba(255,255,255,.15) !important}
.main-header-menu .current-menu-item>.menu-link{background:rgba(255,255,255,.22) !important;color:#fff !important;box-shadow:inset 0 -3px 0 #b9f0d3}
.ast-header-social-wrap,.ast-builder-social-element,.header-social-item{display:none !important}
.entry-title,.entry-content h1{color:var(--bh-blue) !important;font-weight:700 !important}
.entry-header .entry-title:after{content:"";display:block;width:64px;height:4px;margin-top:10px;border-radius:2px;background:linear-gradient(90deg,var(--bh-blue2),var(--bh-green2))}
.entry-content h2,.entry-content h3,.bh-box h2,.bh-box h3{color:var(--bh-blue) !important}
.bh-box{background:#fff !important;border:1px solid var(--bh-line) !important;border-left:5px solid var(--bh-green) !important;border-radius:12px !important;box-shadow:0 6px 18px rgba(16,42,67,.08);padding:24px !important;font-family:inherit !important}
.bh-btn{background:linear-gradient(135deg,var(--bh-blue2),var(--bh-green)) !important;border-radius:8px !important;box-shadow:0 3px 10px rgba(21,101,192,.25);transition:transform .15s,filter .15s}
.bh-btn:hover{filter:brightness(1.08);transform:translateY(-1px)}
.bh-btn-danger{background:#c62828 !important;box-shadow:0 3px 10px rgba(198,40,40,.25)}
.bh-input,.bh-textarea{border:1px solid #c5d5e4 !important;border-radius:8px !important;background:#fbfdff}
.bh-input:focus,.bh-textarea:focus{outline:none;border-color:var(--bh-blue2) !important;box-shadow:0 0 0 3px rgba(21,101,192,.15)}
.bh-table{border-radius:10px;overflow:hidden;box-shadow:0 2px 8px rgba(16,42,67,.06)}
.bh-table th{background:var(--bh-blue) !important;color:#fff !important;font-weight:600}
.bh-table tr:nth-child(even) td{background:#f5f9fc}
.bh-table tr:hover td{background:#eaf6f0}
.site-footer,.site-below-footer-wrap,.site-primary-footer-wrap,.ast-small-footer{background:#0b2f4f !important;color:#cfe3f2 !important}
.site-footer a{color:#9fe0c0 !important}
.bh-btn,.bh-btn:visited,button.bh-btn{color:#fff !important;border:none !important}
```

| Elementua | Diseinua |
|---|---|
| Goiburua | Urdinetik berdera doan gradientea, itzala eta marra berdea |
| Menua | Testu zuria, uneko orria nabarmenduta, sare sozialetako ikonoak ezkutatuta |
| Izenburuak | Urdinez, azpian marra urdin-berdea |
| Txartelak (`.bh-box`) | Zuriak, ertz berdea ezkerrean, ertz biribilduak eta itzala |
| Botoiak | Gradiente urdin-berdea; *hover* efektua |
| Taulak | Goiburua urdinez, errenkada txandakatuak, *hover* berdexka |
| Irisgarritasuna | Kontraste handiko modua (`.bh-box.high-contrast`) |
| Letra-tipoa | Sistemakoa (`Segoe UI`, Roboto…): ez da letra-tipo externorik deskargatzen |

## 11. WordPress orriak

| Orria (ID) | Edukia (shortcode-ak) | Funtzioa |
|---|---|---|
| **Intranet-Hasiera** (57) — hasierako orria | `[bh_login]` + `[bh_sentsorea]` | Login / ongietorria + sentsoreak |
| **Iruzkizunak** (59) | `[bh_iruzkinak]` | Iruzkinak |

```text
$ wp option get page_on_front
57
```

Menua: *Inicio · Iruzkizunak · Intranet-Hasiera · GLPI Ticketing* (`https://intranet.biohealth.local/glpi`).

## 12. HTTPS eta Apache

### 12.1 Ziurtagiria

| | |
|---|---|
| Fitxategia | `/etc/ssl/certs/intranet.crt` + `/etc/ssl/private/intranet.key` |
| Emailea | **CA-pfsense** (pfSense-ko CA) |
| SAN | `DNS:intranet.biohealth.local`, `IP:192.168.10.4` |

### 12.2 HTTP (80) → HTTPS birbideratzea

```apache
# /etc/apache2/sites-available/000-default.conf  (192.168.10.4)
<VirtualHost *:80>
	ServerAdmin webmaster@localhost
	DocumentRoot /var/www/html
	ErrorLog ${APACHE_LOG_DIR}/error.log
	CustomLog ${APACHE_LOG_DIR}/access.log combined
	ServerName intranet.biohealth.local
	RewriteEngine On
	RewriteCond %{REQUEST_URI} !^/glpi
	RewriteRule ^/(.*)$ https://intranet.biohealth.local/$1 [R=301,L]
</VirtualHost>
```

`/glpi` salbuesten da GLPI inbentario-agenteek HTTP bidez bidali ahal izateko.

### 12.3 HTTPS (443)

```apache
# /etc/apache2/sites-available/default-ssl.conf  (192.168.10.4)
<IfModule mod_ssl.c>
    <VirtualHost _default_:443>
        ServerAdmin webmaster@localhost
        DocumentRoot /var/www/html
        ErrorLog ${APACHE_LOG_DIR}/error.log
        CustomLog ${APACHE_LOG_DIR}/access.log combined
        SSLEngine on
        SSLCertificateFile /etc/ssl/certs/intranet.crt
        SSLCertificateKeyFile /etc/ssl/private/intranet.key
        <FilesMatch "\.(cgi|shtml|phtml|php)$">
                SSLOptions +StdEnvVars
        </FilesMatch>
        <Directory /usr/lib/cgi-bin>
                SSLOptions +StdEnvVars
        </Directory>
    </VirtualHost>
</IfModule>
```

### 12.4 WordPress-en URLak (`wp-config.php`)

```php
define('WP_HOME', 'https://intranet.biohealth.local');
define('WP_SITEURL', 'https://intranet.biohealth.local');
```

> Lehen `http://` zegoen hemen, eta horregatik WordPress-ek sortutako esteka guztiak HTTP ziren eta nabigatzaileak *"Ez da segurua"* erakusten zuen, ziurtagiria zuzena izan arren.

## 13. Babeskopiak (2 sistema)

### 13.1 1. sistema: script propioa + cron

`/usr/local/bin/backup_wordpress.sh`:

```bash
#!/bin/bash
FECHA=$(date +%Y-%m-%d_%H-%M)
DESTINO="/var/backups/wordpress"

# 1. Copia de todos los archivos de WordPress (temas, plugins y uploads)
tar -czf "$DESTINO/wp_files_$FECHA.tar.gz" -C /var/www/html --exclude="glpi" .

# 2. Copia de la base de datos de WordPress desde db01 (192.168.10.3)
mysqldump -h 192.168.10.3 -u admin_bio -p'********' wordpress > "$DESTINO/wp_db_$FECHA.sql"

# 3. Mantener solo las copias de los últimos 7 días
find "$DESTINO" -type f -mtime +7 -delete
```

| Urratsa | Komandoa | Emaitza |
|---|---|---|
| 1 | `tar -czf … --exclude="glpi"` | `wp_files_YYYY-MM-DD_HH-MM.tar.gz` (~44 MB) |
| 2 | `mysqldump -h 192.168.10.3 … wordpress` | `wp_db_YYYY-MM-DD_HH-MM.sql` (~1,7 MB) |
| 3 | `find … -mtime +7 -delete` | 7 egun baino zaharragoak ezabatu |

Programazioa (`crontab -l`, root):

```cron
30 12 * * 1-5 /usr/local/bin/backup_wordpress.sh >> /var/log/backup_wordpress.log 2>&1
```

- Astelehenetik ostiralera, **12:30 UTC = 13:30** (Madril). Zerbitzariak IsardVDIn eskola-orduetan bakarrik daude piztuta; lehen 02:00etan zegoen eta ez zen inoiz exekutatzen.
- Irteera `/var/log/backup_wordpress.log`-en gordetzen da.

```text
$ ls /var/backups/wordpress/
wp_db_2026-12-14_17-05.sql
wp_files_2026-12-14_17-05.tar.gz
```

Leheneratzea:

```bash
# Fitxategiak
sudo tar -xzf /var/backups/wordpress/wp_files_<DATA>.tar.gz -C /var/www/html
sudo chown -R www-data:www-data /var/www/html
# Datu-basea
mysql -h 192.168.10.3 -u admin_bio -p wordpress < /var/backups/wordpress/wp_db_<DATA>.sql
```

### 13.2 2. sistema: UpdraftPlus

Instalazioa WP-CLI bidez (`www-data` erabiltzailearekin, fitxategien jabetza zuzena izateko):

```bash
curl -sSL -o /usr/local/bin/wp https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar
chmod 755 /usr/local/bin/wp
sudo -u www-data wp --path=/var/www/html plugin install updraftplus --activate
sudo -u www-data wp --path=/var/www/html eval 'global $updraftplus; $updraftplus->boot_backup(1, 1);'
```

```text
$ ls /var/www/html/wp-content/updraft/
backup_2026-12-14-1808_BioHealth_2e5aa98ede1f-db.gz
backup_2026-12-14-1808_BioHealth_2e5aa98ede1f-others.zip
backup_2026-12-14-1808_BioHealth_2e5aa98ede1f-plugins.zip
backup_2026-12-14-1808_BioHealth_2e5aa98ede1f-themes.zip
backup_2026-12-14-1808_BioHealth_2e5aa98ede1f-uploads.zip
log.2e5aa98ede1f.txt
```

**Segurtasuna:** UpdraftPlus-ek `.htaccess` bat sortzen du, baina Apache-k `AllowOverride None` duenez ez da aplikatzen, eta kopiak webetik deskarga zitezkeen (200). Konponbidea:

```apache
# /etc/apache2/conf-available/updraft-deny.conf
# UpdraftPlus babeskopiak ez dira webetik deskargagarriak izan behar
<Directory /var/www/html/wp-content/updraft>
    Require all denied
</Directory>
```

```bash
a2enconf updraft-deny && apache2ctl configtest && systemctl reload apache2
curl -sk -o /dev/null -w "%{http_code}\n" https://intranet.biohealth.local/wp-content/updraft/backup_…-db.gz
# 403
```

Leheneratzea: *WordPress panela → Ezarpenak → UpdraftPlus → Babeskopia lehengoratu*.

### 13.3 Konparaketa

| | 1. sistema (scripta) | 2. sistema (UpdraftPlus) |
|---|---|---|
| Teknologia | `tar` + `mysqldump` | WordPress plugina |
| Edukia | Fitxategi guztiak + `wordpress` DB | DB + pluginak + gaiak + uploads + bestelakoak |
| Kokapena | `/var/backups/wordpress/` | `wp-content/updraft/` (403) |
| Programazioa | cron (astegunak 13:30) | Eskuz / plugineko programazioa |
| Atxikipena | 7 egun | Pluginaren ezarpenak |
| Leheneratzea | Komando-lerroa | WordPress panela (klik batean) |

## 14. GLPI integrazioa

- Ongietorri-paneleko *GLPI Ticketing-era sartu* botoia eta menuko *GLPI Ticketing* elementua → `https://intranet.biohealth.local/glpi`.
- **LDAP direktorioa** eguneratuta: `192.168.10.1` (Windows Server zaharra, jada ez dago) → **`192.168.10.100`** (DC01), `DC=biohealth,DC=local`, 389 ataka.
- **Inbentarioa** eguneratuta:

| Mota | Izena | Inbentario-zk. |
|---|---|---|
| Ordenagailua | db01 - Ubuntu Server MariaDB-MongoDB (192.168.10.3) | BH-SRV-003 |
| Ordenagailua | www-dmz - Ubuntu Server Web DMZ WordPress-DNS-SFTP (192.168.20.10) | BH-SRV-DMZ-010 |
| Ordenagailua | DC01 - Windows Server AD-DNS-DFS (192.168.10.100) | BH-SRV-100 |
| Ordenagailua | jfbkasgfle - Windows 11 bezeroa LAN | BH-PC-LAN-01 |
| Ordenagailua | BezeroDMZ - Windows bezeroa DMZ | BH-PC-DMZ-01 |
| Sare-gailua | fw01 - pfSense suebakia (LAN .254 - DMZ .254) | BH-FW-01 |

- **Proba-txartela #3** (Gertakaria): *"db01 - Sentsoreen datuak ez dira eguneratzen intranetean"*.

## 15. Egiaztapenak

```text
$ curl -s  -o /dev/null -w "%{http_code} %{redirect_url}\n" http://intranet.biohealth.local/
301 https://intranet.biohealth.local/
$ curl -sk -o /dev/null -w "%{http_code}\n" https://intranet.biohealth.local/
200
$ curl -sk -o /dev/null -w "%{http_code}\n" https://intranet.biohealth.local/wp-login.php
200
$ curl -sk -o /dev/null -w "%{http_code}\n" https://intranet.biohealth.local/glpi/
200
$ curl -sk https://intranet.biohealth.local/ | grep -cE "googleapis|gstatic"
0
$ php -l wp-content/plugins/biohealth-intranet/biohealth-intranet.php
No syntax errors detected
```

| Proba | Espero dena | Egiaztapena |
|---|---|---|
| HTTP → HTTPS | 301 | ✅ `curl` (goian) |
| Iruzkina argitaratu | Taulan, egilearekin | ✅ intranetean probatuta |
| Iruzkina ezabatu | Desagertu + `historikoa`-n erregistroa | ✅ `v_historikoa` (DELETE) |
| `admin` tokikoarekin login (MariaDB) | Ongietorri-panela | ✅ |
| `wp-content/updraft/` deskargatu | 403 | ✅ `curl` |
| Saiorik gabe beste orri bat | Hasierara birbideratu | 📸 pantaila-argazkiarekin osatzeko |
| LDAP erabiltzailearekin login | Ongietorri-panela | 📸 DC01 piztuta dagoenean probatzeko |
| Pasahitz okerra | Mezu generikoa | 📸 pantaila-argazkiarekin osatzeko |

## 16. Hobekuntzak

| Arloa | Proposamena |
|---|---|
| Iruzkinak | Baimen-egiaztapena, POST + nonce, *soft delete* (6.3 atala) |
| Kredentzialak | DB pasahitza `wp-config.php`-n konstante gisa edo ingurune-aldagai batean, ez pluginean |
| LDAP | `ldaps://` (636) edo StartTLS |
| Babeskopiak | Kopia bat beste makina batera (`rsync` → `db01`), 3-2-1 araua |
| PHP | 7.4 → 8.x (7.4-k ez du euskarririk) |
| GLPI | `install/install.php` ezabatu, `session.cookie_secure = on`, `session.cookie_httponly = on` |

## 17. Eranskinak: kode osoa

### 17.1 `biohealth-intranet.php` (osoa)

Fitxategia: [`kodea/biohealth-intranet.php`](kodea/biohealth-intranet.php)

<details markdown="1">
<summary>Ireki kode osoa (270 lerro)</summary>

```php
<?php
/*
Plugin Name: BioHealth Intranet & Sensor
Description: Conecta WordPress con biohealth_db (192.168.10.3) mediante vistas, funciones y procedimientos almacenados.
Version: 1.0
Author: BioHealth Taldea
*/

if (!defined('ABSPATH')) exit;

// 0. Bloquear todas las dependencias externas (Google Fonts y emojis de WP)
add_filter('astra_enable_google_fonts', '__return_false');
add_action('wp_enqueue_scripts', function() {
    wp_dequeue_style('astra-google-fonts');
    wp_deregister_style('astra-google-fonts');
}, 99);
remove_action('wp_head', 'print_emoji_detection_script', 7);
remove_action('wp_print_styles', 'print_emoji_styles');
// 0b. Google Fonts-en preconnect estekak kendu (Astra-k gehitzen ditu)
add_filter('wp_resource_hints', function ($urls, $relation) {
    if ($relation !== 'preconnect') { return $urls; }
    return array_values(array_filter($urls, function ($u) {
        $h = is_array($u) ? ($u['href'] ?? '') : $u;
        return strpos($h, 'fonts.googleapis.com') === false && strpos($h, 'fonts.gstatic.com') === false;
    }));
}, 99, 2);

// 1. Iniciar sesión PHP y cargar CSS local sin dependencias externas
add_action('init', function() {
    if (!session_id()) session_start();
});

add_action('wp_enqueue_scripts', function() {
    wp_enqueue_style('bh-estilo-local', plugin_dir_url(__FILE__) . 'css/estilo.css', array(), filemtime(__DIR__ . '/css/estilo.css'));
});

// 1B. Ocultar el menú y bloquear el resto de páginas si no hay sesión iniciada
add_filter('wp_nav_menu_objects', function($items) {
    if (!isset($_SESSION['bh_user'])) {
        return array_filter($items, function($item) {
            return stripos($item->title, 'Intranet') !== false;
        });
    }
    return $items;
});

add_action('template_redirect', function() {
    if (!isset($_SESSION['bh_user']) && !is_front_page() && !is_admin()) {
        wp_redirect(home_url('/'));
        exit;
    }
});

// 2. Conexión PDO a biohealth_db en 192.168.10.3
function bh_get_db() {
    $host = '192.168.10.3';
    $db   = 'biohealth_db';
    $user = 'intra_user';
    $pass = '********';   // (dokumentazio publikoan ezkutatuta)
    return new PDO("mysql:host=$host;dbname=$db;charset=utf8mb4", $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION
    ]);
}

// 3. SHORTCODE [bh_login] -> Login con contraseña encriptada y enlace a GLPI
add_shortcode('bh_login', function() {
    try {
        $pdo = bh_get_db();
    } catch (PDOException $e) {
        return "<div class='bh-box'><p style='color:red;'>Errorea datu-basearekin konektatzean: " . htmlspecialchars($e->getMessage()) . "</p></div>";
    }

    $error = '';

    if (isset($_GET['bh_logout'])) {
        unset($_SESSION['bh_user']);
        return "<div class='bh-box'><p>Saioa itxi duzu. <a href='?' class='bh-btn'>Berriz sartu</a></p></div>";
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['bh_login_submit'])) {
        $erab = trim($_POST['username']);
        $pass = $_POST['password'];
        $autentikatuta = false;

        // A) Intentar autenticar primero contra LDAP / Active Directory del dominio
        $ldap_host = "ldap://192.168.10.100"; // <-- PON AQUÍ LA IP DE TU CONTROLADOR DE DOMINIO
        $dominio   = "biohealth.local";     // <-- PON AQUÍ TU DOMINIO (ej. biohealth.local)

        if (function_exists('ldap_connect')) {
            $ldap = @ldap_connect($ldap_host);
            if ($ldap) {
                ldap_set_option($ldap, LDAP_OPT_PROTOCOL_VERSION, 3);
                ldap_set_option($ldap, LDAP_OPT_REFERRALS, 0);
                if (@ldap_bind($ldap, $erab . "@" . $dominio, $pass)) {
                    $autentikatuta = true;
                }
                @ldap_unbind($ldap);
            }
        }

        // B) Respaldo: validar contra sp_login en MariaDB (admin / usuarios locales)
        if (!$autentikatuta) {
            $stmt = $pdo->prepare("CALL sp_login(?)");
            $stmt->execute([$erab]);
            $user = $stmt->fetch(PDO::FETCH_ASSOC);
            $stmt->closeCursor();

            if ($user && password_verify($pass, $user['password_hash'])) {
                $autentikatuta = true;
            }
        }

        if ($autentikatuta) {
            $_SESSION['bh_user'] = $erab;
            echo "<script>window.location.href=window.location.href;</script>";
            exit;
        } else {
            $error = "<p style='color:#c62828; font-weight:bold;'>Erabiltzailea edo pasahitza okerra da.</p>";
        }
    }

    if (isset($_SESSION['bh_user'])) {
        return "<div class='bh-box' id='bh-main-box'>
                    <h3>Ongi etorri, " . htmlspecialchars($_SESSION['bh_user']) . "!</h3>
                    <p>Barne-sarea eta zerbitzuetarako sarbide zuzena:</p>
                    <a href='/glpi' target='_blank' class='bh-btn'>GLPI Ticketing-era sartu</a>
                    <a href='?bh_logout=1' class='bh-btn bh-btn-danger'>Saioa itxi</a>
                </div>";
    }

    return "<div class='bh-box' style='max-width:420px;'>
        <h3>BioHealth Intranet - Saioa Hasi</h3>
        $error
        <form method='POST'>
            <label>Erabiltzailea:</label>
            <input type='text' name='username' class='bh-input' required>
            <label>Pasahitza:</label>
            <input type='password' name='password' class='bh-input' required>
            <button type='submit' name='bh_login_submit' class='bh-btn' style='width:100%;'>Sartu</button>
        </form>
    </div>";
});

// 4. SHORTCODE [bh_iruzkinak] -> Comentarios (Vista + Función + Procedimientos)
add_shortcode('bh_iruzkinak', function() {
    if (!isset($_SESSION['bh_user'])) {
        return "<div class='bh-box'><p>Mesedez, hasi saioa iruzkinak ikusteko eta idazteko.</p></div>";
    }

    $pdo = bh_get_db();

    if ($_SERVER['REQUEST_METHOD'] === 'POST' && !empty($_POST['bh_mezua'])) {
        $stmt = $pdo->prepare("CALL sp_gehitu_iruzkina(?, ?)");
        $stmt->execute([$_SESSION['bh_user'], $_POST['bh_mezua']]);
        $stmt->closeCursor();
    }

    if (isset($_GET['bh_ezabatu'])) {
        $stmt = $pdo->prepare("CALL sp_ezabatu_iruzkina(?)");
        $stmt->execute([(int)$_GET['bh_ezabatu']]);
        $stmt->closeCursor();
    }

    // Consulta usando la VISTA v_iruzkinak y la FUNCIÓN fn_iruzkin_kopurua
    $iruzkinak = $pdo->query("SELECT id, erabiltzailea, mezua, data FROM v_iruzkinak")->fetchAll(PDO::FETCH_ASSOC);
    $stmt_kop = $pdo->prepare("SELECT fn_iruzkin_kopurua(?)");
    $stmt_kop->execute([$_SESSION['bh_user']]);
    $kop = $stmt_kop->fetchColumn();

    $html = "<div class='bh-box'>
        <h3>Langileen Iruzkinak (Zure iruzkin kopurua: $kop)</h3>
        <form method='POST'>
            <textarea name='bh_mezua' rows='3' class='bh-textarea' placeholder='Idatzi zure iruzkina hemen...' required></textarea>
            <button type='submit' class='bh-btn'>Argitaratu</button>
        </form>
        <hr>
        <h4>Iruzkinen Kudeaketa Panela</h4>
        <table class='bh-table'>
            <tr><th>Erabiltzailea</th><th>Mezua</th><th>Data</th><th>Kudeaketa</th></tr>";

    foreach ($iruzkinak as $i) {
        $html .= "<tr>
            <td>" . htmlspecialchars($i['erabiltzailea']) . "</td>
            <td>" . nl2br(htmlspecialchars($i['mezua'])) . "</td>
            <td>{$i['data']}</td>
            <td><a href='?bh_ezabatu={$i['id']}' class='bh-btn bh-btn-danger' style='padding:5px 10px;'>Ezabatu</a></td>
        </tr>";
    }
    return $html . "</table></div>";
});

// 5. SHORTCODE [bh_sentsorea] -> Media del día + Lecturas en tiempo real (MongoDB)
add_shortcode('bh_sentsorea', function() {
    if (!isset($_SESSION['bh_user'])) return "";

    try {
        $manager = new MongoDB\Driver\Manager("mongodb://192.168.10.3:27017");

        // A) Calcular la media del día actual (ej. "2026-11-26")
        $egunActual = date('Y-m-d');
        $cmd = new MongoDB\Driver\Command([
            'aggregate' => 'lecturas_sensores',
            'pipeline'  => [
                ['$match' => ['fecha_texto' => new MongoDB\BSON\Regex("^$egunActual")]],
                ['$group' => [
                    '_id'      => null,
                    'avg_temp' => ['$avg' => '$temperatura'],
                    'avg_hum'  => ['$avg' => '$humedad'],
                    'avg_db'   => ['$avg' => '$db_aprox'],
                    'avg_agua' => ['$avg' => '$nivel_agua']
                ]]
            ],
            'cursor' => new stdClass(),
        ]);
        $aggCursor = $manager->executeCommand('biohealth_nosql', $cmd);
        $stats = current($aggCursor->toArray());

        $mTemp = $stats ? number_format($stats->avg_temp, 2) : '-';
        $mHum  = $stats ? number_format($stats->avg_hum, 2)  : '-';
        $mDb   = $stats ? number_format($stats->avg_db, 1)   : '-';
        $mAgua = $stats ? number_format($stats->avg_agua, 0) : '-';

        // B) Últimas 10 lecturas en tiempo real
        $query = new MongoDB\Driver\Query([], [
            'sort'  => ['fecha' => -1],
            'limit' => 10
        ]);
        $cursor = $manager->executeQuery('biohealth_nosql.lecturas_sensores', $query);

        $html = "<div class='bh-box'>
            <h3>CPD Sentsorea (MongoDB - Zuzenean)</h3>
            <div style='background:#f1f5f9; border-left:4px solid #0f5c4c; padding:10px 14px; margin-bottom:14px; border-radius:4px; font-size:0.95em;'>
                <strong>Eguneko batez bestekoa ({$egunActual}):</strong> &nbsp;
                🌡️ {$mTemp} °C &nbsp;|&nbsp; 💧 {$mHum} % &nbsp;|&nbsp; 🔊 {$mDb} dB &nbsp;|&nbsp; 🌊 {$mAgua} %
            </div>
            <table class='bh-table'>
                <tr>
                    <th>Data</th>
                    <th>Tenperatura (°C)</th>
                    <th>Hezetasuna (%)</th>
                    <th>Zarata (dB)</th>
                    <th>Ur-maila</th>
                    <th>Egoera</th>
                </tr>";

        foreach ($cursor as $doc) {
            $temp    = floatval($doc->temperatura ?? 0);
            $hum     = floatval($doc->humedad ?? 0);
            $db      = floatval($doc->db_aprox ?? 0);
            $agua    = floatval($doc->nivel_agua ?? 0);
            $aguaRaw = intval($doc->agua_raw ?? 0);
            $data    = esc_html($doc->fecha_texto ?? '-');

            $egoera = ($temp > 28.0 || $hum > 70.0 || $db > 75.0 || $agua > 80.0) ? 'Alerta' : 'Normala';

            $html .= "<tr>
                <td>{$data}</td>
                <td>" . number_format($temp, 2) . " °C</td>
                <td>" . number_format($hum, 2) . " %</td>
                <td>" . number_format($db, 1) . " dB</td>
                <td>" . number_format($agua, 0) . " % (raw: {$aguaRaw})</td>
                <td><strong>{$egoera}</strong></td>
            </tr>";
        }

        return $html . "</table></div>";
    } catch (Exception $e) {
        return "<div class='bh-box'><p>Errorea MongoDB-rekin konektatzean: " . esc_html($e->getMessage()) . "</p></div>";
    }
});
```

</details>

### 17.2 `css/estilo.css` (osoa)

Fitxategia: [`kodea/estilo.css`](kodea/estilo.css)

[⬅ Hasierara itzuli](../)
