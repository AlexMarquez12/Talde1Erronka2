# Intraneta WordPress gabe (HTML + CSS + JS + PHP)

Intraneta **WordPress gabe** berregin da, `intranet` zerbitzarian (192.168.10.4) zuzenean Apache-k zerbitzatzen duen web-aplikazio gisa. Funtzionalitate bera du (login, ongietorria, GLPI, iruzkinak, sentsoreak) eta diseinu korporatibo bera (urdina + berdea).

🌐 `https://intranet.biohealth.local/` · 📁 `/var/www/intranet/`

## 1. Egitura

```text
/var/www/intranet/
├── index.html          ← web-orri nagusia (orri bakarra, 4 ikuspegi)
├── css/
│   └── estilo.css      ← diseinu korporatiboa (lokala)
├── js/
│   ├── app.js          ← bezero aldeko logika ($.ajax)
│   └── jquery.min.js   ← jQuery, LOKALEAN (ez CDN-tik)
└── php/
    └── api.php         ← zerbitzari aldeko API-a (fitxategi bakarra)
```

| Geruza | Lengoaia | Non exekutatzen da | Zer egiten du |
|---|---|---|---|
| `index.html` | HTML | Nabigatzailea | Orriaren egitura eta kontenedoreak |
| `css/estilo.css` | CSS | Nabigatzailea | Diseinu korporatiboa |
| `js/app.js` | Javascript + jQuery | Nabigatzailea | PHP-ri datuak eskatu/bidali eta orria eguneratu |
| `php/api.php` | PHP | Apache (zerbitzaria) | Datu-baseekin hitz egin eta JSON-a itzuli |

> `jquery.min.js` (jQuery 3.7.1) ez dago repositorioan (hirugarrenen liburutegia da): instalatzean `code.jquery.com`-etik behin bakarrik deskargatzen da zerbitzarira. Nabigatzaileak beti **zerbitzari lokaletik** kargatzen du.
>
> ⚠️ Ez erabili WordPress-ek dakarren kopia (`wp-includes/js/jquery/jquery.min.js`): amaieran `jQuery.noConflict()` du eta `$` desagertzen da; lehen probetan orria hutsik agertzen zen horregatik. Badaezpada, `app.js`-ek `var $ = window.jQuery;` egiten du hasieran.

## 2. Datuen ibilbidea

```text
 Nabigatzailea                          Apache (192.168.10.4)                 db01 (192.168.10.3)          DC01 (.10.100)
 ─────────────                          ─────────────────────                 ───────────────────          ──────────────
 index.html ─┐
 estilo.css  │  HTTPS (443)
 app.js ─────┼──── $.ajax ─────────────►  php/api.php ──── PDO ────────────►  MariaDB biohealth_db
             │   GET  ?ekintza=...          │                                  (ikuspegiak, funtzioak,
             │   POST param = JSON          │                                   prozedurak, triggerrak)
             │                              ├──── MongoDB driver ─────────►  MongoDB biohealth_nosql
             │                              └──── ldap_bind ──────────────────────────────────────►  Active Directory
             │  ◄──── JSON {msg, data} ─────┘
 app.js-ek DOM-a eguneratzen du (taulak, mezuak)
```

1. `index.html` kargatzean, `app.js`-ek `getSaioa()` exekutatzen du.
2. Javascript-ek `$.ajax` bidez `php/api.php`-ri eskatzen dio (GET) edo bidaltzen dio (POST, `param` izeneko JSON paketea).
3. PHP-k datu-basera konektatzen du (PDO), prozedura/ikuspegia exekutatzen du eta emaitza **JSON** gisa itzultzen du: `{"msg": "success", "data": [...]}`.
4. Javascript-ek erantzuna jasotzen du eta orrian txertatzen du.

## 3. API-a (`php/api.php`)

PHP fitxategi **bakarra** da; ekintza `?ekintza=` parametroarekin aukeratzen da.

| Ekintza | Metodoa | Parametroak (`param`) | Datu-basean | Erantzuna |
|---|---|---|---|---|
| `saioa` | GET | — | — | `{msg:"success", data:{erabiltzailea}}` edo `data:null` |
| `login` | POST | `{erabiltzailea, pasahitza}` | LDAP → `CALL sp_login(?)` + `password_verify()` | `{msg:"success", data:{erabiltzailea, metodoa}}` / 401 |
| `logout` | POST | — | — | `{msg:"success: saioa itxi da"}` |
| `iruzkinak` | GET | — | `SELECT … FROM v_iruzkinak` + `SELECT fn_iruzkin_kopurua(?)` | `{msg:"success", data:{iruzkinak:[…], nireKopurua}}` |
| `iruzkinaGehitu` | POST | `{mezua}` | `CALL sp_gehitu_iruzkina(?, ?)` | `{msg:"Success: iruzkina argitaratu da."}` |
| `iruzkinaEzabatu` | POST | `{id}` | `CALL sp_ezabatu_iruzkina(?)` → `tr_iruzkinak_delete` | `{msg:"Success: 1 iruzkin ezabatu da."}` |
| `sentsoreak` | GET | — | MongoDB: `aggregate` + `find` (azken 10) | `{msg:"success", data:{batezbestekoa, irakurketak}}` |

Adibidea (Javascript → PHP, dokumentazioko patroia):

```javascript
var paramData = { 'id': id };                      // JSON bezala enpaketatu
$.ajax({
    url: "./php/api.php?ekintza=iruzkinaEzabatu",
    type: 'POST',
    dataType: 'json',
    data: { param: JSON.stringify(paramData) },    // 'param' izenarekin bidali
    success: function (response) {
        mezua(response.msg);                       // PHP-ren mezua erakutsi
        getIruzkinak();                            // zerrenda berriz kargatu
    },
    error: function (xhr) { ajaxErrorea(xhr); }
});
```

```php
$param = json_decode($_POST['param']);             // JS-k bidalitakoa irakurri
$stmt = $pdo->prepare('CALL sp_ezabatu_iruzkina(:id)');
$stmt->bindParam(':id', $id, PDO::PARAM_INT);
$stmt->execute();
if ($stmt->rowCount() > 0) {
    erantzun("Success: $zenbat iruzkin ezabatu da.");
} else {
    erantzun('fail: ez da iruzkinik aurkitu ID horrekin.');
}
```

## 4. Intraneta nola erabili

| Ikuspegia | Nola iritsi | Zer dago |
|---|---|---|
| **Login** | `https://intranet.biohealth.local/` (saiorik gabe) | Erabiltzailea + pasahitza |
| **Hasiera** | Logeatu ondoren automatikoki / menua → *Hasiera* | Ongietorria, **GLPI**rako botoia, iruzkin kopurua, CPD laburpena |
| **Iruzkinak** | Menua → *Iruzkinak* | Iruzkin berria idatzi, iruzkin guztiak (egilearekin), kudeaketa-panela (ezabatu) |
| **Sentsoreak** | Menua → *Sentsoreak* | Eguneko batez bestekoa + azken 10 irakurketak (MongoDB), *Freskatu* botoia |
| **GLPI** | Menua → *GLPI Ticketing* | `https://intranet.biohealth.local/glpi` (fitxa berrian) |
| **Saioa itxi** | Menuko botoi gorria | Saioa amaitu eta login-era itzuli |

Menua saioa hasi ondoren bakarrik agertzen da. Oinean *Kontraste handia* botoia dago (irisgarritasuna).

## 5. Segurtasuna

| Neurria | Nola |
|---|---|
| Pasahitz enkriptatuak | `password_verify()` bcrypt hash-aren aurka (`sp_login`); pasahitza ez da datu-basean testu lauan gordetzen |
| Bi login sistema | 1) Active Directory (LDAP bind, DC01) · 2) MariaDB tokiko kontuak |
| Logeatzean hasierara | `location.hash = '#hasiera'` |
| Saioa | PHP saio arrunta (cookie-a `HttpOnly`, `Secure`, nabigatzailea ixtean amaitzen da); `session_regenerate_id()` logeatzean |
| API babestuta | `iruzkinak`, `iruzkinaGehitu`, `iruzkinaEzabatu`, `sentsoreak` → saiorik gabe **401** |
| SQL injekzioa | Prepared statement-ak (`bindParam`) + prozedurak; `intra_user`-ek ez du taularik ukitzen |
| XSS | Javascript-ek `.text()` erabiltzen du (HTML-a ez da interpretatzen) |
| Egilea ezin da faltsutu | Iruzkinaren egilea **saiotik** hartzen da, ez nabigatzailetik |
| Erroreak | Xehetasunak `error_log`-era; erabiltzaileari mezu orokorra |
| Kredentzialak | `api.php` `640 root:www-data`; repositorioan pasahitza `********` |

## 6. Kanpo-liburutegien dependentzia

| Lehen (WordPress) | Orain |
|---|---|
| Astra gaiaren Google Fonts (`fonts.googleapis.com`) | Sistemako letra-tipoak (`Segoe UI`, Roboto…) |
| WordPress emojiak (`s.w.org`) | Unicode emojiak zuzenean |
| Dokumentazioko adibideak jQuery CDN-tik kargatzen du (`code.jquery.com`) | `js/jquery.min.js` **lokala** |

Ondorioz, intraneta **Internet gabe** ere badabil: nabigatzaileak 192.168.10.4-ra bakarrik egiten ditu eskaerak.

## 7. Iruzkinen kudeaketa

- Saioa hasita duten erabiltzaile **denek** idatz ditzakete iruzkinak.
- Kudeaketa-panelean (taula) iruzkin bakoitzak **Ezabatu** botoia du, eta ID bidez ezabatzeko formularioa ere badago. Gaur egun **edozein langilek** ezaba dezake edozein iruzkin.
- Ezabaketa bakoitza `tr_iruzkinak_delete` triggerrak `historikoa` taulan gordetzen du.

**Modu egokiagoa:**
1. Saioan rola gorde (`sp_login`-ek `rol` itzultzen du) eta ezabatzea **egileari edo `admin` rolari** bakarrik baimendu, zerbitzarian egiaztatuta.
2. `sp_ezabatu_iruzkina_seguru(p_id, p_user, p_rol)` prozedura: `DELETE … WHERE id = p_id AND (erabiltzailea = p_user OR p_rol = 'admin')`.
3. CSRF token bat saioan eta POST bakoitzean bidali.
4. Ezabaketa logikoa (*soft delete*): `ezabatuta` zutabea eta `UPDATE`, datua berreskuratu ahal izateko.

## 8. Instalazioa zerbitzarian

```bash
B=https://raw.githubusercontent.com/AlexMarquez12/Talde1Erronka2/develop/02_WAE_IAW/kodea/intranet
D=/var/www/intranet
mkdir -p $D/css $D/js $D/php
for f in index.html css/estilo.css js/app.js php/api.php; do curl -fsSL "$B/$f" -o "$D/$f"; done
curl -fsSL https://code.jquery.com/jquery-3.7.1.min.js -o $D/js/jquery.min.js
# api.php-n '********' ordez benetako pasahitza jarri
chown -R root:www-data $D
find $D -type d -exec chmod 755 {} +
find $D -type f -exec chmod 644 {} +
chmod 640 $D/php/api.php
```

Apache (`000-default.conf` eta `default-ssl.conf`, aurreko bertsioak `/root/*.bak-wp`):

```apache
DocumentRoot /var/www/intranet
Alias /glpi /var/www/html/glpi
```

```bash
apache2ctl configtest && systemctl reload apache2
```

Babeskopia-scriptari (`/usr/local/bin/backup_wordpress.sh`) lerro bat gehitu zaio:

```bash
tar -czf "$DESTINO/intranet_$FECHA.tar.gz" -C /var/www intranet
```

## 9. Egiaztapenak

```text
/ 200
/php/api.php?ekintza=saioa 200
/php/api.php?ekintza=iruzkinak 401        ← saiorik gabe ezin da ezer irakurri
/glpi/ 200
/js/jquery.min.js 200
http80 301 https://intranet.biohealth.local/

$ curl -sk -X POST https://localhost/php/api.php?ekintza=login --data-urlencode 'param={"erabiltzailea":"probaez","pasahitza":"okerra"}'
{ "msg": "error: erabiltzailea edo pasahitza okerra da", "data": null }  HTTP401
```

📸 Login orria · Hasiera · Iruzkinak · Sentsoreak (pantaila-argazkiekin osatzeko)
