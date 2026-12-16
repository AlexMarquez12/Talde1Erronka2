# 02 · WAE / IAW — Web aplikazioen ezarpena

 · **Zerbitzaria:** `intranet` (UbuntuServer2Erronka) · **IPa:** 192.168.10.4 · **URLa:** `https://intranet.biohealth.local`

| Osagaia | Bertsioa |
|---|---|
| Sistema eragilea | Ubuntu Server 20.04.3 LTS |
| Web zerbitzaria | Apache/2.4.41 (Ubuntu) + mod_ssl + mod_rewrite |
| Zerbitzari aldeko lengoaia | PHP 7.4.3 (PDO MySQL, MongoDB, LDAP hedapenak) |
| Bezero aldeko lengoaia | HTML5 + CSS3 + Javascript hutsa (`fetch`, liburutegirik gabe) |
| Datu-baseak | MariaDB 10.3 (`biohealth_db`) + MongoDB 7.0 (`biohealth_nosql`) · db01 |
| Autentifikazioa | Active Directory (DC01, LDAP) + MariaDB (bcrypt) |
| Laguntza-zerbitzua | GLPI 10.0.12 |
| Eduki-kudeatzailea | WordPress (babeskopiekin: script + UpdraftPlus) |

[⬅ Hasierara itzuli](../)

---

## Aurkibidea

1. [Sarrera eta eskakizunak](#1-sarrera-eta-eskakizunak)
2. [Arkitektura eta fitxategien egitura](#2-arkitektura-eta-fitxategien-egitura)
3. [Datuen ibilbidea](#3-datuen-ibilbidea)
4. [Zerbitzari aldea: `api.php`](#4-zerbitzari-aldea-apiphp)
5. [Bezero aldea: `app.js`](#5-bezero-aldea-appjs)
6. [Orria eta diseinu korporatiboa: `index.html` + `estilo.css`](#6-orria-eta-diseinu-korporatiboa-indexhtml--estilocss)
7. [Login eta sarbide-kontrola](#7-login-eta-sarbide-kontrola)
8. [Iruzkinak](#8-iruzkinak)
9. [CPD sentsoreak (MongoDB)](#9-cpd-sentsoreak-mongodb)
10. [GLPI integrazioa](#10-glpi-integrazioa)
11. [Kanpo-liburutegirik gabe](#11-kanpo-liburutegirik-gabe)
12. [Apache eta HTTPS](#12-apache-eta-https)
13. [Instalazioa](#13-instalazioa)
14. [Babeskopiak](#14-babeskopiak)
15. [Intraneta nola erabili (erabiltzaile-gida)](#15-intraneta-nola-erabili-erabiltzaile-gida)
16. [Egiaztapenak](#16-egiaztapenak)
17. [Hobekuntzak](#17-hobekuntzak)
18. [Kodea](#18-kodea)

---

## 1. Sarrera eta eskakizunak

BioHealth-eko langileen **intraneta** web-aplikazio propio bat da, `intranet` zerbitzarian Apache-k zuzenean zerbitzatzen duena. Bi zatitan banatuta dago:

- **Bezero aldea** (nabigatzailean exekutatzen da): `index.html`, `estilo.css` eta `app.js`.
- **Zerbitzari aldea** (Apache-k exekutatzen du): `api.php`, datu-baseekin hitz egiten duen API-a.

Javascript-ek PHP-ri datuak **eskatzen** eta **bidaltzen** dizkio nabigatzailearen `fetch()` funtzio natiboarekin (AJAX, liburutegirik gabe); PHP-k datu-basera konektatu, kontsulta exekutatu eta emaitza **JSON** formatuan itzultzen du. Horrela zerbitzari aldea (API-a) bezero ezberdinek erabil dezakete (web-orria, mugikorreko aplikazio bat…).

| Eskakizuna | Nola betetzen da |
|---|---|
| Login orria | `index.html` → *Login* ikuspegia |
| Ongietorria eta GLPI atzipena | *Hasiera* ikuspegia + menuko *GLPI Ticketing* |
| Iruzkin-orria | *Iruzkinak* ikuspegia (ikusi, egilea, idatzi, kudeaketa-panela) |
| Nabigatzeko menua | Goiburuko menua (saioa hasi ondoren) |
| Diseinu korporatiboa | `estilo.css`: urdina + berdea ikuspegi guztietan |
| Pasahitz enkriptatuak | bcrypt (`password_verify`) |
| Beste login sistema bat | Active Directory (LDAP) |
| Datu-baserako sarbidea | PDO → ikuspegiak, funtzioak eta prozedurak |
| Kanpo-liburutegirik ez | Javascript hutsa (`fetch`), letra-tipo lokalak, CDN-rik ez |

## 2. Arkitektura eta fitxategien egitura

```text
/var/www/intranet/                 ← Apache-ren DocumentRoot
├── index.html                     ← web-orri nagusia (orri bakarra, 4 ikuspegi)
├── css/
│   └── estilo.css                 ← diseinu korporatiboa
├── js/
│   └── app.js                     ← bezero aldeko logika (fetch, liburutegirik gabe)
└── php/
    └── api.php                    ← API-a (PHP fitxategi bakarra)

/var/www/html/glpi/                ← GLPI (Alias /glpi)
```

![Intranetaren fitxategiak zerbitzarian](irudiak/w01_egitura.png)
*`/var/www/intranet` zerbitzarian: jabea `root:www-data`; `api.php` `640` (pasahitza duelako). Argazkia `fetch`-era pasatu aurrekoa da: `js/jquery.min.js` ez da gehiago behar.*

| Konexioa | Helburua | Protokoloa |
|---|---|---|
| Nabigatzailea → intraneta | 192.168.10.4:443 | HTTPS |
| `api.php` → `biohealth_db` | 192.168.10.3:3306 | MySQL (PDO), `intra_user` |
| `api.php` → MongoDB | 192.168.10.3:27017 | MongoDB driver |
| `api.php` → Active Directory | 192.168.10.100:389 | LDAP v3 |

## 3. Datuen ibilbidea

```text
 NABIGATZAILEA                      APACHE · 192.168.10.4                db01 · 192.168.10.3          DC01 · .10.100
 ─────────────                      ─────────────────────                ───────────────────          ──────────────
 index.html ──┐
 estilo.css   │   HTTPS
 app.js ──────┼── fetch ────────►  php/api.php ──── PDO ──────────────►  MariaDB · biohealth_db
              │  GET  ?ekintza=…        │                                  ├─ v_iruzkinak (ikuspegia)
              │  POST param=JSON        │                                  ├─ fn_iruzkin_kopurua (funtzioa)
              │                         │                                  ├─ sp_login / sp_gehitu_iruzkina /
              │                         │                                  │  sp_ezabatu_iruzkina (prozedurak)
              │                         │                                  └─ tr_iruzkinak_delete → historikoa
              │                         ├──── MongoDB driver ──────────►  MongoDB · lecturas_sensores ◄── Python ◄── Arduino
              │                         └──── ldap_bind ───────────────────────────────────────────────────►  Active Directory
              │  ◄─── JSON {msg, data} ─┘
 app.js-ek orria eguneratzen du (taulak, mezuak, menua)
```

| # | Fluxua | Bidea | Datuak |
|---|---|---|---|
| 1 | Login | `app.js` → `api.php?ekintza=login` → AD edo `sp_login` | Erabiltzailea + pasahitza (HTTPS) |
| 2 | Iruzkinak irakurri | `api.php?ekintza=iruzkinak` → `v_iruzkinak` + `fn_iruzkin_kopurua` | Zerrenda + nire kopurua |
| 3 | Iruzkina idatzi | `api.php?ekintza=iruzkinaGehitu` → `sp_gehitu_iruzkina` | Egilea (saiotik) + mezua |
| 4 | Iruzkina ezabatu | `api.php?ekintza=iruzkinaEzabatu` → `sp_ezabatu_iruzkina` → triggerra | ID-a |
| 5 | Sentsoreak | `api.php?ekintza=sentsoreak` → MongoDB (agregazioa + azken 10) | T, hezetasuna, dB, ura |

## 4. Zerbitzari aldea: `api.php`

PHP fitxategi **bakarra** da; ekintza `?ekintza=` parametroarekin aukeratzen da. Erantzun guztiak JSON dira, bi zatirekin: `msg` (`success`, `error: …`, `Success: …` edo `fail: …`) eta `data` (datu-baseko emaitza).

| Ekintza | Metodoa | `param` | Datu-basean | Saioa |
|---|---|---|---|---|
| `saioa` | GET | — | — | Ez |
| `login` | POST | `{erabiltzailea, pasahitza}` | LDAP → `CALL sp_login(?)` + `password_verify()` | Ez |
| `logout` | POST | — | — | — |
| `iruzkinak` | GET | — | `SELECT … FROM v_iruzkinak` + `SELECT fn_iruzkin_kopurua(?)` | **Bai** |
| `iruzkinaGehitu` | POST | `{mezua}` | `CALL sp_gehitu_iruzkina(?, ?)` | **Bai** |
| `iruzkinaEzabatu` | POST | `{id}` | `CALL sp_ezabatu_iruzkina(?)` | **Bai** |
| `sentsoreak` | GET | — | MongoDB `aggregate` + `find` | **Bai** |

![API-aren ekintzak eta datu-baseko deiak](irudiak/w07_api_datubasea.png)
*`api.php`: ekintza bakoitza (`case`) eta erabiltzen dituen ikuspegia, funtzioa eta prozedurak.*

### 4.1 Datu-basera konektatu

```php
function konektatu()
{
    global $host, $db, $user, $pass, $charset;
    $dsn = "mysql:host=$host;dbname=$db;charset=$charset";
    $options = [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,   // erroreak salbuespen gisa
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,         // emaitzak array asoziatibo gisa
        PDO::ATTR_EMULATE_PREPARES   => false,                    // benetako prepared statement-ak
    ];
    return new PDO($dsn, $user, $pass, $options);
}
```

`intra_user`-ek `rol_intranet_app` rola du: **ikuspegiak irakurri eta prozedurak/funtzioak exekutatu** baino ezin du egin, ez du tauletarako sarbiderik (ikus [DBKSA · 10](../01_DBKSA/#10-erabiltzaileak-rolak-eta-baimenak)).

### 4.2 JSON erantzuna eta Javascript-ek bidalitako parametroa

```php
// JSON erantzuna bidali eta amaitu
function erantzun($msg, $data = null, $kodea = 200)
{
    http_response_code($kodea);
    echo json_encode(['msg' => $msg, 'data' => $data], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    exit();
}

// Javascript-ek POST bidez 'param' izenarekin bidalitako JSON-a irakurri
function parametroak()
{
    if (!isset($_POST['param'])) {
        erantzun('error: parametroak falta dira', null, 400);
    }
    $param = json_decode($_POST['param']);
    if (!is_object($param)) {
        erantzun('error: parametroak ez dira zuzenak', null, 400);
    }
    return $param;
}
```

### 4.3 Adibidea: iruzkinak irakurri (ikuspegia + funtzioa)

```php
case 'iruzkinak':
    saioaBeharrezkoa();
    $pdo = konektatu();

    $stmt = $pdo->prepare('SELECT id, erabiltzailea, mezua, data FROM v_iruzkinak');
    $stmt->execute();
    $iruzkinak = $stmt->fetchAll();

    $stmt = $pdo->prepare('SELECT fn_iruzkin_kopurua(:erab) AS kop');
    $stmt->bindParam(':erab', $_SESSION['bh_user']);
    $stmt->execute();
    $kop = (int)$stmt->fetchColumn();

    erantzun('success', ['iruzkinak' => $iruzkinak, 'nireKopurua' => $kop]);
```

### 4.4 Adibidea: iruzkina ezabatu (prozedura + konfirmazio-mezua)

```php
case 'iruzkinaEzabatu':
    metodoa('POST');
    saioaBeharrezkoa();
    $param = parametroak();
    $id = isset($param->id) ? (int)$param->id : 0;
    if ($id <= 0) {
        erantzun('error: ID okerra', null, 400);
    }

    $pdo = konektatu();
    $stmt = $pdo->prepare('CALL sp_ezabatu_iruzkina(:id)');
    $stmt->bindParam(':id', $id, PDO::PARAM_INT);
    $stmt->execute();
    $zenbat = $stmt->rowCount();
    $stmt->closeCursor();

    // rowCount()-ek triggerrak historikoa-n txertatutako lerroa ere zenbatzen du
    if ($zenbat > 0) {
        erantzun('Success: iruzkina ezabatu da.');
    }
    erantzun('fail: ez da iruzkinik aurkitu ID horrekin.');
```

`rowCount()`-ek benetan lerroren bat ezabatu den egiaztatzen du, eta `msg`-ean emaitza bidaltzen zaio Javascript-i. Kopurua ez da mezuan erakusten, ezabatze-triggerrak `historikoa` taulan egiten duen txertaketa ere zenbatzen baitu. `closeCursor()` beharrezkoa da `CALL` baten ondoren (prozedurek emaitza-multzo gehigarri bat itzultzen dute).

### 4.5 Erroreak

```php
} catch (\PDOException $e) {
    error_log('BioHealth API (PDO): ' . $e->getMessage());
    erantzun('error: datu-basearekin arazo bat egon da', 0, 500);
}
```

Xehetasun teknikoak Apache-ren `error.log`-era doaz; erabiltzaileak mezu orokor bat baino ez du ikusten.

![API-aren babesa](irudiak/w04_api_segurtasuna.png)
*Saiorik gabe → `401`; pasahitz okerra → mezu generikoa; `login` GET bidez → `405 metodo okerra`.*

## 5. Bezero aldea: `app.js`

Javascript-ek bi lan nagusi ditu: **PHP-ri datuak eskatu/bidali** eta **web-orriari edukia gehitu, aldatu edo kentzea**.

### 5.1 Orria kargatzean

```javascript
document.addEventListener("DOMContentLoaded", function () {
    document.getElementById('idLoginForm').addEventListener('submit', login);
    document.getElementById('btnLogout').addEventListener('click', logout);
    document.getElementById('btnGehitu').addEventListener('click', iruzkinaGehitu);
    document.getElementById('btnEzabatu').addEventListener('click', function () {
        iruzkinaEzabatu(document.getElementById('inIdEzabatu').value);
    });
    document.getElementById('btnFreskatu').addEventListener('click', getSentsoreak);
    document.getElementById('btnKontrastea').addEventListener('click', kontrasteaAldatu);
    window.addEventListener('hashchange', ikuspegiaErakutsi);   // menua
    getSaioa();                                                  // saioa irekita al dago?
});
```

### 5.2 AJAX `fetch()` bidez: `api()` funtzioa

Eskaera guztiak funtzio bakar batetik pasatzen dira. `fetch()` nabigatzailearen funtzio natiboa da: ez du jQuery-rik edo beste liburutegirik behar.

```javascript
function api(ekintza, paramData, post) {
    var aukerak = {
        method: 'GET',
        credentials: 'same-origin',                 // saioaren cookiea bidali
        headers: { 'Accept': 'application/json' }
    };
    if (paramData || post) {
        aukerak.method = 'POST';
        aukerak.body = new URLSearchParams(paramData ? { param: JSON.stringify(paramData) } : {});
    }
    return fetch(API + "?ekintza=" + ekintza, aukerak).then(function (erantzuna) {
        return erantzuna.json().catch(function () { return null; }).then(function (json) {
            if (!erantzuna.ok) {                    // 401, 405, 500... -> errorea
                var errorea = new Error(json && json.msg ? json.msg : 'HTTP ' + erantzuna.status);
                errorea.status = erantzuna.status;
                errorea.json = json;
                throw errorea;
            }
            return json;
        });
    });
}
```

| | jQuery `$.ajax` (lehen) | `fetch()` (orain) |
|---|---|---|
| Liburutegia | jQuery behar du (`jquery.min.js`) | Ez, nabigatzailean dago |
| Erantzuna | `success` / `error` callback-ak | Promesak: `.then()` / `.catch()` |
| HTTP erroreak (401, 405…) | `error`-era zuzenean | `erantzuna.ok` begiratu behar da |
| POST datuak | `data: {param: …}` | `body: new URLSearchParams({param: …})` |

### 5.3 PHP-ri datuak eskatu (GET) eta kontenedorean txertatu

```javascript
function getIruzkinak() {
    api('iruzkinak')
        .then(function (response) {
            var d = response.data;
            testuaJarri(['idKopurua', 'idKopuruaHasiera'], d.nireKopurua);
            var taula = taulaSortu(['ID', 'Erabiltzailea', 'Mezua', 'Data', 'Kudeaketa']);
            var tbody = taula.querySelector('tbody');
            d.iruzkinak.forEach(function (i) {
                var btn = sortu('button', 'Ezabatu', 'bh-btn bh-btn-danger bh-btn-txikia');
                btn.addEventListener('click', function () { iruzkinaEzabatu(i.id); });
                var tr = document.createElement('tr');
                tr.appendChild(sortu('td', i.id));
                tr.appendChild(sortu('td', i.erabiltzailea));
                tr.appendChild(sortu('td', i.mezua, 'bh-mezua-gelaxka'));
                tr.appendChild(sortu('td', i.data));
                var tdBtn = document.createElement('td');
                tdBtn.appendChild(btn);
                tr.appendChild(tdBtn);
                tbody.appendChild(tr);
            });
            document.getElementById('idContainerIruzkinak').replaceChildren(taula);
        })
        .catch(ajaxErrorea);
}
```

`sortu()` laguntzaileak `textContent` erabiltzen du beti: datu-baseko testua **ez da HTML gisa interpretatzen** (XSS erasoen aurka). Norbaitek `<script>` idazten badu, testu gisa ikusten da, ez da exekutatzen.

### 5.4 PHP-ri datuak bidali (POST + `param`)

```javascript
function iruzkinaGehitu() {
    var testua = document.getElementById('inMezua').value.trim();   // datuak irakurri
    if (testua === '') { mezua('Idatzi iruzkin bat lehenengo.', true); return; }

    var paramData = { 'mezua': testua };                             // JSON bezala enpaketatu

    api('iruzkinaGehitu', paramData)                                 // POST, 'param' izenarekin
        .then(function (response) {
            mezua(response.msg, !ondo(response));                    // PHP-ren mezua erakutsi
            if (ondo(response)) { document.getElementById('inMezua').value = ''; }
            getIruzkinak();                                          // zerrenda berriz kargatu
        })
        .catch(ajaxErrorea);
}
```

### 5.5 Ikuspegiak eta menua

Orri bakarreko aplikazioa da: `index.html`-ek lau `<section>` ditu (*Login*, *Hasiera*, *Iruzkinak*, *Sentsoreak*) eta `ikuspegiaErakutsi()`-k URLaren `#` zatiaren arabera (`#hasiera`, `#iruzkinak`, `#sentsoreak`) bat erakusten du. Saiorik gabe **Login** bakarrik erakusten da eta menua ezkutatuta dago.

## 6. Orria eta diseinu korporatiboa: `index.html` + `estilo.css`

Osasun-enpresa denez, **urdina** (konfiantza) eta **berdea** (osasuna) erabiltzen dira ikuspegi guztietan.

| Aldagaia | Kolorea | Erabilera |
|---|---|---|
| `--bh-blue` | `#0b4f8a` | Izenburuak, tauletako goiburuak |
| `--bh-blue2` | `#1565c0` | Estekak, botoien gradientea |
| `--bh-green` | `#178a5b` | Txartelen ertza, botoien gradientea |
| `--bh-green2` | `#22a86b` | Goiburuaren azpiko marra |
| `--bh-red` | `#c62828` | *Ezabatu*, *Saioa itxi* |

| Elementua | Diseinua |
|---|---|
| Goiburua | Urdinetik berdera doan gradientea, logoa eta menua |
| Txartelak (`.bh-box`) | Zuriak, ertz berdea ezkerrean, ertz biribilduak eta itzala |
| Botoiak (`.bh-btn`) | Gradiente urdin-berdea; ezabatzekoak gorriak |
| Taulak (`.bh-table`) | Goiburua urdinez, errenkada txandakatuak; alertak gorrixkaz |
| Mezuak | Berdea (ondo) / gorria (errorea), 5 segundoan desagertzen dira |
| Login-a | Pantailaren erdian (flexbox), saioa hasi aurretik |
| Oina | Urdin iluna + *Kontraste handia* botoia (irisgarritasuna) |
| Letra-tipoa | Sistemakoa (`Segoe UI`, Roboto…), ez da ezer deskargatzen |

Orriak `translate="no"` du, nabigatzaileak testua euskaratik itzul ez dezan.

![Login orria](irudiak/w10_login.png)
*Login orria: saiorik gabe menua ezkutatuta dago.*

![Hasiera](irudiak/w11_hasiera.png)
*Hasiera: ongietorria, GLPIrako botoia eta laburpen-txartelak.*

## 7. Login eta sarbide-kontrola

Intranetak **bi autentifikazio-sistema** ditu, bata bestearen ordezko gisa:

| Ordena | Sistema | Nori | Nola |
|---|---|---|---|
| 1 | **Active Directory (LDAP)** | Domeinuko langileak | `ldap_bind('erabiltzailea@biohealth.local', pasahitza)` DC01-en (192.168.10.100) |
| 2 | **MariaDB** | Tokiko kontuak (`admin`…) edo DC01 eskuragarri ez dagoenean | `CALL sp_login(?)` + `password_verify()` (bcrypt) |

```php
// A) Active Directory (LDAP bind)
$ldap = @ldap_connect($ldapHost);
ldap_set_option($ldap, LDAP_OPT_PROTOCOL_VERSION, 3);
ldap_set_option($ldap, LDAP_OPT_REFERRALS, 0);
ldap_set_option($ldap, LDAP_OPT_NETWORK_TIMEOUT, 3);
if (@ldap_bind($ldap, $erab . '@' . $domeinua, $pasa)) { $ondo = true; $metodoa = 'LDAP'; }

// B) Ordezkoa: MariaDB-ko sp_login prozedura + password_verify (bcrypt)
$stmt = $pdo->prepare('CALL sp_login(:erab)');
$stmt->bindParam(':erab', $erab);
$stmt->execute();
$lerroa = $stmt->fetch();
if ($lerroa && password_verify($pasa, $lerroa['password_hash'])) { $ondo = true; $metodoa = 'MariaDB'; }

// Ondo bada: saio berria eta hasierara
session_regenerate_id(true);
$_SESSION['bh_user'] = $erab;
```

| Neurria | Nola |
|---|---|
| Pasahitz enkriptatuak | bcrypt hash-a datu-basean; `password_verify()` PHPn |
| Logeatzean hasierara | `location.hash = '#hasiera'` |
| Saioa | PHP saio arrunta: cookie-a `HttpOnly` eta `Secure`, nabigatzailea ixtean amaitzen da |
| Saio-finkapenaren aurka | `session_regenerate_id(true)` logeatzean |
| API babestua | Saiorik gabe → `401` |
| Mezu generikoa | *"erabiltzailea edo pasahitza okerra da"* (ez da esaten zein den okerra) |
| SQL injekzioa | Prepared statement-ak + prozedurak |
| XSS | Javascript-ek `textContent` erabiltzen du (ez `innerHTML`) |

![Pasahitz okerra](irudiak/w16_pasahitz_okerra.png)
*Pasahitz okerrarekin: mezu generikoa, gorriz.*

## 8. Iruzkinak

| Funtzionalitatea | Inplementazioa |
|---|---|
| Datu-baseko iruzkinak ikusi | `v_iruzkinak` ikuspegia (berrienetik hasita) |
| **Egilea** ikusten da | Taulako *Erabiltzailea* zutabea |
| Iruzkin berriak idatzi | `sp_gehitu_iruzkina`; egilea **saiotik** hartzen da (ezin da faltsutu) |
| Nire iruzkin kopurua | `fn_iruzkin_kopurua` funtzioa, izenburuan |
| Kudeaketa-panela | Iruzkin bakoitzak *Ezabatu* botoia + ID bidez ezabatzeko formularioa |
| Auditoria | `tr_iruzkinak_delete` triggerrak `historikoa` taulan gordetzen du |

Saioa hasita duten erabiltzaile **denek** idatz ditzakete iruzkinak, eta kudeaketa-panelean **edozein langilek** ezaba dezake edozein iruzkin (berrespena eskatzen da).

![Iruzkinak](irudiak/w12_iruzkinak.png)
*Iruzkinen orria: idazteko eremua eta kudeaketa-panela (egilea, mezua, data, Ezabatu).*

![Iruzkina argitaratuta](irudiak/w13_iruzkina_gehitu.png)
*Iruzkina argitaratu ondoren: PHP-ren konfirmazio-mezua eta zerrenda eguneratuta.*

### 8.1 Modu egokiagoa

1. **Baimena zerbitzarian egiaztatu**: saioan `rol`-a gorde (`sp_login`-ek itzultzen du) eta ezabatzea **egileari edo `admin` rolari** bakarrik baimendu:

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

2. **CSRF token** bat saioan sortu eta POST bakoitzean bidali.
3. **Ezabaketa logikoa** (*soft delete*): `ezabatuta TINYINT(1)` zutabea eta `DELETE` ordez `UPDATE`, datua berreskuratu ahal izateko (ikuspegiak `WHERE ezabatuta = 0` iragaziko luke).
4. *Ezabatu* botoia ezkutatu egilea edo administratzailea ez denarentzat.

## 9. CPD sentsoreak (MongoDB)

Arduinoko sentsoreen datuak (tenperatura, hezetasuna, zarata, ur-maila) Python script batek MongoDBn gordetzen ditu (`biohealth_nosql.lecturas_sensores`). Intranetak:

- **Eguneko batez bestekoa** kalkulatzen du (`$match` gaurko egunarekin + `$group` `$avg`-ekin).
- **Azken 10 irakurketak** erakusten ditu (`sort fecha -1`, `limit 10`).
- **Alerta** markatzen du: T > 28 °C, hezetasuna > 70 %, zarata > 75 dB edo ura > 80 %.

```php
$cmd = new MongoDB\Driver\Command([
    'aggregate' => 'lecturas_sensores',
    'pipeline'  => [
        ['$match' => ['fecha_texto' => new MongoDB\BSON\Regex('^' . $gaur)]],
        ['$group' => [
            '_id'      => null,
            'avg_temp' => ['$avg' => '$temperatura'],
            'avg_hum'  => ['$avg' => '$humedad'],
            'avg_db'   => ['$avg' => '$db_aprox'],
            'avg_agua' => ['$avg' => '$nivel_agua'],
        ]],
    ],
    'cursor' => new stdClass(),
]);
$stats = current($manager->executeCommand('biohealth_nosql', $cmd)->toArray());
```

![Sentsoreak](irudiak/w14_sentsoreak.png)
*CPD sentsoreen ikuspegia: eguneko batez bestekoa eta azken irakurketak.*

## 10. GLPI integrazioa

- Hasierako *GLPI Ticketing-era sartu* botoia eta menuko *GLPI Ticketing* → `https://intranet.biohealth.local/glpi` (fitxa berrian).
- Apache-n `Alias /glpi /var/www/html/glpi`.
- **LDAP direktorioa**: DC01 (`192.168.10.100`), `DC=biohealth,DC=local`, 389 ataka.
- **Inbentarioa**:

| Mota | Izena | Inbentario-zk. |
|---|---|---|
| Ordenagailua | db01 - Ubuntu Server MariaDB-MongoDB (192.168.10.3) | BH-SRV-003 |
| Ordenagailua | www-dmz - Ubuntu Server Web DMZ WordPress-DNS-SFTP (192.168.20.10) | BH-SRV-DMZ-010 |
| Ordenagailua | DC01 - Windows Server AD-DNS-DFS (192.168.10.100) | BH-SRV-100 |
| Ordenagailua | jfbkasgfle - Windows 11 bezeroa LAN | BH-PC-LAN-01 |
| Ordenagailua | BezeroDMZ - Windows bezeroa DMZ | BH-PC-DMZ-01 |
| Sare-gailua | fw01 - pfSense suebakia (LAN .254 - DMZ .254) | BH-FW-01 |

- **Proba-txartela #3** (Gertakaria): *"db01 - Sentsoreen datuak ez dira eguneratzen intranetean"*.

![GLPI](irudiak/w15_glpi.png)
*GLPI intranetetik irekita.*

## 11. Kanpo-liburutegirik gabe

Intraneta **Internet gabe** ere badabil: nabigatzaileak `192.168.10.4`-ri bakarrik egiten dizkio eskaerak.

| Arriskua | Konponbidea |
|---|---|
| Javascript liburutegiak (jQuery CDN-tik…) | **Liburutegirik ez**: AJAXa nabigatzailearen `fetch()` funtzioarekin |
| Google Fonts (`fonts.googleapis.com`) | Sistemako letra-tipoak (`Segoe UI`, Roboto, Helvetica, Arial) |
| Ikono-liburutegiak (Font Awesome…) | Unicode ikurrak (✚ 💬 🌡️ 💧 🔊 🌊) |
| CSS framework-ak (Bootstrap…) | `estilo.css` propioa |

![Kanpo-esteka bakar bat ere ez](irudiak/w05_kanpo_liburutegirik_ez.png)
*`grep`: HTML, CSS eta JS fitxategietan ez dago `http(s)://` esteka bakar bat ere; baliabide guztiak lokalak dira.*


## 12. Apache eta HTTPS

| | |
|---|---|
| Ziurtagiria | `/etc/ssl/certs/intranet.crt` + `/etc/ssl/private/intranet.key` |
| Emailea | **CA-pfsense** (pfSense-ko CA, bezeroetan konfiantzazkoa) |
| SAN | `DNS:intranet.biohealth.local`, `IP:192.168.10.4` |

`/etc/apache2/sites-available/000-default.conf` (80 → 443):

```apache
<VirtualHost *:80>
	ServerAdmin webmaster@localhost
	DocumentRoot /var/www/intranet
	Alias /glpi /var/www/html/glpi
	ErrorLog ${APACHE_LOG_DIR}/error.log
	CustomLog ${APACHE_LOG_DIR}/access.log combined
	ServerName intranet.biohealth.local
	RewriteEngine On
	RewriteCond %{REQUEST_URI} !^/glpi
	RewriteRule ^/(.*)$ https://intranet.biohealth.local/$1 [R=301,L]
</VirtualHost>
```

`/etc/apache2/sites-available/default-ssl.conf` (443):

```apache
<IfModule mod_ssl.c>
    <VirtualHost _default_:443>
        ServerAdmin webmaster@localhost
        DocumentRoot /var/www/intranet
        Alias /glpi /var/www/html/glpi
        ErrorLog ${APACHE_LOG_DIR}/error.log
        CustomLog ${APACHE_LOG_DIR}/access.log combined
        SSLEngine on
        SSLCertificateFile /etc/ssl/certs/intranet.crt
        SSLCertificateKeyFile /etc/ssl/private/intranet.key
    </VirtualHost>
</IfModule>
```

`/glpi` HTTP bidez ere uzten da, GLPI inbentario-agenteek bidal dezaten.

![Apache konfigurazioa](irudiak/w02_apache.png)
*Ostalari birtualak: `DocumentRoot /var/www/intranet`, `Alias /glpi`, 301 birbideratzea eta ziurtagiria; `Syntax OK`.*

## 13. Instalazioa

```bash
# 1. Fitxategiak (repositorioko kodea/ karpetatik)
D=/var/www/intranet
mkdir -p $D/css $D/js $D/php
cp index.html  $D/
cp estilo.css  $D/css/
cp app.js      $D/js/
cp api.php     $D/php/
rm -f $D/js/jquery.min.js        # lehengo bertsiotik geratu bada: ez da behar

# 2. api.php-n '********' ordez intra_user-en pasahitza jarri

# 3. Baimenak
chown -R root:www-data $D
find $D -type d -exec chmod 755 {} +
find $D -type f -exec chmod 644 {} +
chmod 640 $D/php/api.php

# 4. PHP hedapenak eta Apache
apt install php-mysql php-ldap php-mongodb
a2enmod ssl rewrite
a2ensite default-ssl
apache2ctl configtest && systemctl reload apache2
```

## 14. Babeskopiak

### 14.1 1. sistema: script propioa + cron

`/usr/local/bin/backup_wordpress.sh`:

```bash
#!/bin/bash
FECHA=$(date +%Y-%m-%d_%H-%M)
DESTINO="/var/backups/wordpress"

# 1. Copia de todos los archivos de WordPress (temas, plugins y uploads)
tar -czf "$DESTINO/wp_files_$FECHA.tar.gz" -C /var/www/html --exclude="glpi" .
tar -czf "$DESTINO/intranet_$FECHA.tar.gz" -C /var/www intranet

# 2. Copia de la base de datos de WordPress desde db01 (192.168.10.3)
mysqldump -h 192.168.10.3 -u admin_bio -p'********' wordpress > "$DESTINO/wp_db_$FECHA.sql"

# 3. Mantener solo las copias de los últimos 7 días
find "$DESTINO" -type f -mtime +7 -delete
```

| Urratsa | Emaitza |
|---|---|
| `tar … /var/www/html` | WordPress-en fitxategiak (`wp_files_*.tar.gz`) |
| `tar … intranet` | Intranetaren fitxategiak (`intranet_*.tar.gz`) |
| `mysqldump … wordpress` | WordPress-en datu-basea (`wp_db_*.sql`) |
| `find … -mtime +7 -delete` | 7 egun baino zaharragoak ezabatu |

Programazioa (`crontab -l`, root): astelehenetik ostiralera 12:30 UTC (13:30 Madril; zerbitzariak eskola-orduetan bakarrik daude piztuta).

```cron
30 12 * * 1-5 /usr/local/bin/backup_wordpress.sh >> /var/log/backup_wordpress.log 2>&1
```

![Babeskopiak](irudiak/w06_babeskopiak.png)
*Scripta (pasahitza ezkutatuta), cron-a eta sortutako kopiak.*

**Leheneratzea:**

```bash
# Intraneta
tar -xzf /var/backups/wordpress/intranet_<DATA>.tar.gz -C /var/www
# WordPress-en fitxategiak
tar -xzf /var/backups/wordpress/wp_files_<DATA>.tar.gz -C /var/www/html
chown -R www-data:www-data /var/www/html
# WordPress-en datu-basea
mysql -h 192.168.10.3 -u admin_bio -p wordpress < /var/backups/wordpress/wp_db_<DATA>.sql
```

### 14.2 2. sistema: UpdraftPlus (WordPress)

```bash
sudo -u www-data wp --path=/var/www/html plugin install updraftplus --activate
sudo -u www-data wp --path=/var/www/html eval 'global $updraftplus; $updraftplus->boot_backup(1, 1);'
```

Kopiak `wp-content/updraft/`-en gordetzen dira (`-db.gz`, `-plugins.zip`, `-themes.zip`, `-uploads.zip`, `-others.zip`) eta Apache-k webetik blokeatzen ditu (`/etc/apache2/conf-available/updraft-deny.conf` → `Require all denied`). Leheneratzea: *WordPress panela → Ezarpenak → UpdraftPlus → Lehengoratu*.

| | Scripta | UpdraftPlus |
|---|---|---|
| Edukia | Intraneta + WordPress fitxategiak + DB | WordPress: DB + pluginak + gaiak + uploads |
| Programazioa | cron (astegunak) | Eskuz / pluginaren programazioa |
| Leheneratzea | Komando-lerroa | WordPress panela |


## 15. Kodea

[`kodea/`](kodea/) karpetan intranetaren lau fitxategiak daude:

| Fitxategia | Zerbitzarian | Lerroak | Edukia |
|---|---|---|---|
| [`index.html`](kodea/index.html) | `/var/www/intranet/index.html` | 122 | Orriaren egitura: goiburua, menua, 4 ikuspegi, oina |
| [`estilo.css`](kodea/estilo.css) | `/var/www/intranet/css/estilo.css` | 256 | Diseinu korporatiboa |
| [`app.js`](kodea/app.js) | `/var/www/intranet/js/app.js` | 352 | Bezero aldeko logika (`fetch`, liburutegirik gabe) |
| [`api.php`](kodea/api.php) | `/var/www/intranet/php/api.php` | 312 | API-a (MariaDB, MongoDB, LDAP) |


[⬅ Hasierara itzuli](../)
