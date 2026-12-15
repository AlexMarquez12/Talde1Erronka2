# 03 · SZERI — Sareko zerbitzuak eta Internet

**Arduraduna:** Alex Marquez · **Zerbitzariak:** `www-dmz` (Web_DMZ, 192.168.20.10) eta `intranet` (192.168.10.4)

| Zerbitzua | Softwarea | Zerbitzaria | Ataka |
|---|---|---|---|
| Web publikoa (HTTP/HTTPS) | Apache 2.4 + WordPress (Astra) | www-dmz | 80 → 443 |
| Intraneta (HTTP/HTTPS) | Apache 2.4.41 + WordPress + GLPI | intranet | 80 → 443 |
| DNS | BIND 9 | www-dmz | 53 TCP/UDP |
| SFTP (fitxategi-transferentzia segurua) | OpenSSH (`internal-sftp`) | www-dmz | 22 |
| Suebakia | UFW | www-dmz | — |
| Ziurtagiriak | CA-pfsense | fw01 | — |

[⬅ Hasierara itzuli](../)

---

## Aurkibidea

1. [Topologia](#1-topologia)
2. [Ziurtagiriak eta CA](#2-ziurtagiriak-eta-ca)
3. [Web publikoa (DMZ)](#3-web-publikoa-dmz)
4. [Intraneta (LAN)](#4-intraneta-lan)
5. [DNS zerbitzaria (BIND 9)](#5-dns-zerbitzaria-bind-9)
6. [SFTP zerbitzua (chroot)](#6-sftp-zerbitzua-chroot)
7. [Suebakia (UFW)](#7-suebakia-ufw)
8. [Egiaztapenak](#8-egiaztapenak)
9. [Arazoen ebazpena](#9-arazoen-ebazpena)
10. [Hobekuntzak](#10-hobekuntzak)

---

## 1. Topologia

```text
                            Internet
                                │
                       ┌────────┴────────┐
                       │  fw01 · pfSense │   suebakia + CA-pfsense
                       └───┬─────────┬───┘
          LAN 192.168.10.0/24        │        DMZ 192.168.20.0/24
     ┌─────────────────────┘         └─────────────────────┐
     │                                                     │
 ┌───┴─────────────┐ ┌─────────────────┐       ┌───────────┴──────────┐
 │ db01  .10.3     │ │ intranet .10.4  │       │ www-dmz  .20.10      │
 │ MariaDB/MongoDB │ │ Apache+WP+GLPI  │       │ Apache+WP · BIND9    │
 └─────────────────┘ └─────────────────┘       │ SFTP chroot · UFW    │
 ┌─────────────────┐ ┌─────────────────┐       └──────────────────────┘
 │ DC01  .10.100   │ │ Bezeroak (LAN)  │       ┌──────────────────────┐
 │ AD · DNS        │ │ jfbkasgfle      │       │ BezeroDMZ            │
 └─────────────────┘ └─────────────────┘       └──────────────────────┘
```

**Bi webgune** daude, sare desberdinetan:

| Webgunea | Zerbitzaria | Sarea | Publikoa | Edukia |
|---|---|---|---|---|
| **Web publikoa** | www-dmz · 192.168.20.10 | DMZ | Bai (pfSense bidez) | Enpresaren aurkezpena (WordPress) |
| **Intraneta** | intranet · 192.168.10.4 | LAN | Ez | Langileen intraneta, sentsoreak, iruzkinak, GLPI |

Web publikoa **DMZn** dago: erasotzaile batek konprometitzen badu, pfSense-k DMZ → LAN trafikoa mugatzen du eta ezin da datu-baseetara edo intranetera zuzenean iritsi. Web publikoak **bere datu-base lokala** du (`wordpress_dmz`), LANeko datu-baseetara konektatu gabe.

## 2. Ziurtagiriak eta CA

### 2.1 Ziurtagiri-katea

```text
CA-pfsense (fw01, erro-ziurtagiria)
 ├── intranet.crt     → DNS:intranet.biohealth.local, IP:192.168.10.4
 └── biohealth-dmz.crt → IP:192.168.20.10
```

1. **CA** pfSense-n sortu da (*System → Cert. Manager → CAs*): `CA-pfsense`.
2. Zerbitzari bakoitzaren ziurtagiria CA horrekin sinatu da (*Certificates → Add → Server Certificate*), **SAN** (Subject Alternative Name) eremuekin.
3. Ziurtagiria (`.crt`) eta gako pribatua (`.key`) zerbitzarira kopiatu dira:

```bash
sudo cp biohealth-dmz.crt /etc/ssl/certs/
sudo cp biohealth-dmz.key /etc/ssl/private/
sudo chmod 600 /etc/ssl/private/biohealth-dmz.key
```

4. **CA-pfsense** bezeroetan konfiantzazko erro-ziurtagiri gisa instalatu da (*Konfiantzazko erro-ziurtagiri-emaileak*), eta horregatik nabigatzaileak ez du abisurik erakusten.

### 2.2 Egiaztapena

```text
$ openssl x509 -in /etc/ssl/certs/biohealth-dmz.crt -noout -subject -issuer -enddate -ext subjectAltName
subject=CN = 192.168.20.10
issuer=CN = CA-pfsense
notAfter=Dec  1 07:54:01 2036 GMT
X509v3 Subject Alternative Name:
    IP Address:192.168.20.10

$ openssl x509 -in /etc/ssl/certs/intranet.crt -noout -subject -issuer -ext subjectAltName
subject=CN = intfranet.biohealth.local
issuer=CN = CA-pfsense
X509v3 Subject Alternative Name:
    DNS:intfranet.biohealth.local, IP Address:192.168.10.4, DNS:intranet.biohealth.local
```

> ℹ️ Nabigatzaileek **SAN** eremua egiaztatzen dute (ez CN-a). Helbide-barran idatzitako izenak edo IPak SAN-en egon behar du. Intranetaren ziurtagiriak izena eta IPa ditu; DMZkoak IPa bakarrik (ikus 9. atala).

## 3. Web publikoa (DMZ)

### 3.1 Instalazioa

```bash
sudo apt install apache2 mariadb-server php libapache2-mod-php php-mysql
sudo a2enmod ssl rewrite
sudo a2ensite default-ssl
sudo systemctl reload apache2
```

### 3.2 Ostalari birtualak

**HTTP (80)** — beti HTTPSra birbideratzen du (301):

```apache
# /etc/apache2/sites-available/000-default.conf  (192.168.20.10 · DMZ)
<VirtualHost *:80>
	ServerAdmin webmaster@localhost
	DocumentRoot /var/www/html
	ErrorLog ${APACHE_LOG_DIR}/error.log
	CustomLog ${APACHE_LOG_DIR}/access.log combined
	ServerName www.biohealth.local
	RewriteEngine On
	RewriteRule ^/(.*)$ https://192.168.20.10/$1 [R=301,L]
</VirtualHost>
```

**HTTPS (443)**:

```apache
# /etc/apache2/sites-available/default-ssl.conf  (192.168.20.10 · DMZ)
<IfModule mod_ssl.c>
    <VirtualHost _default_:443>
        ServerAdmin webmaster@localhost
        DocumentRoot /var/www/html
        ErrorLog ${APACHE_LOG_DIR}/error.log
        CustomLog ${APACHE_LOG_DIR}/access.log combined
        SSLEngine on
        SSLCertificateFile /etc/ssl/certs/biohealth-dmz.crt
        SSLCertificateKeyFile /etc/ssl/private/biohealth-dmz.key
        <FilesMatch "\.(cgi|shtml|phtml|php)$">
                SSLOptions +StdEnvVars
        </FilesMatch>
        <Directory /usr/lib/cgi-bin>
                SSLOptions +StdEnvVars
        </Directory>
    </VirtualHost>
</IfModule>
```

| Direktiba | Funtzioa |
|---|---|
| `RewriteRule ^/(.*)$ https://… [R=301,L]` | Eskaera guztiak HTTPSra, bide berarekin (301 = behin betiko) |
| `SSLEngine on` | TLS aktibatu |
| `SSLCertificateFile` / `KeyFile` | CA-pfsense-k sinatutako ziurtagiria eta gakoa |
| `SSLProtocol all -SSLv3` (`mods-enabled/ssl.conf`) | SSLv3 (POODLE) desgaituta |

### 3.3 WordPress publikoa

| | |
|---|---|
| Datu-basea | `wordpress_dmz` (lokala, `wp_dmz_user@localhost`) |
| Gunearen izena | Biohealth-WebD |
| URLa | `https://192.168.20.10` |
| Gaia | Astra |

URLak HTTPSra eguneratu ziren WP-CLI bidez (lehenago `http://`):

```bash
mysqldump wordpress_dmz > /root/wordpress_dmz_pre_https_20261214.sql      # babeskopia
sudo -u www-data wp --path=/var/www/html search-replace 'http://192.168.20.10' 'https://192.168.20.10' --skip-columns=guid
# Success: Made 9 replacements.
sudo -u www-data wp --path=/var/www/html option get home
# https://192.168.20.10
```

### 3.4 Diseinu korporatiboa (intranetaren bera)

Web publikoak intranetaren **itxura bera** du (urdina + berdea). *Must-use* plugin baten bidez egiten da (`wp-content/mu-plugins/`): automatikoki kargatzen da, ezin da paneletik desaktibatu eta ez du gaia aldatzen.

`wp-content/mu-plugins/biohealth-diseinua.php`:

```php
<?php
/*
Plugin Name: BioHealth Diseinua (DMZ)
Description: Intranetaren diseinu korporatibo bera (berdea + urdina) web publikoan. CSS lokala, kanpo-mendekotasunik gabe.
*/
add_action('wp_enqueue_scripts', function () {
    $f = __DIR__ . '/biohealth-diseinua.css';
    wp_enqueue_style('bh-diseinua', content_url('mu-plugins/biohealth-diseinua.css'), array(), filemtime($f));
}, 99);
add_filter('wp_resource_hints', function ($urls, $relation) {
    if ($relation !== 'preconnect') { return $urls; }
    return array_values(array_filter($urls, function ($u) {
        $h = is_array($u) ? ($u['href'] ?? '') : $u;
        return strpos($h, 'fonts.googleapis.com') === false && strpos($h, 'fonts.gstatic.com') === false;
    }));
}, 99, 2);
```

`wp-content/mu-plugins/biohealth-diseinua.css`:

```css
/* ===== BioHealth diseinu korporatiboa - Web publikoa (DMZ) ===== */
:root{--bh-blue:#0b4f8a;--bh-blue2:#1565c0;--bh-green:#178a5b;--bh-green2:#22a86b;--bh-ink:#1f2d3d;--bh-line:#dbe6ef}
body,.site,#content,.site-content,.ast-plain-container,.ast-separate-container,.ast-container,#primary,.entry-content,article.page,article.post,.ast-article-single,.ast-article-post{background:transparent !important}
body{background:linear-gradient(180deg,#eef5fb 0%,#f2f8f4 100%) fixed !important;color:var(--bh-ink) !important;font-family:"Segoe UI",Roboto,Helvetica,Arial,sans-serif !important}
.ast-primary-header-bar,.main-header-bar,.site-header,.ast-main-header-wrap,.ast-above-header-bar,.ast-below-header-bar{background:linear-gradient(90deg,var(--bh-blue) 0%,#13706f 60%,var(--bh-green) 100%) !important;border-bottom:3px solid var(--bh-green2) !important;box-shadow:0 3px 14px rgba(11,79,138,.25)}
.site-title a,.site-description,.ast-site-identity a{color:#fff !important}
.main-header-menu .menu-link,.ast-builder-menu .menu-item>.menu-link{color:#fff !important;font-weight:600 !important;border-radius:8px;padding:8px 14px !important;transition:background .2s}
.main-header-menu .menu-item:hover>.menu-link{background:rgba(255,255,255,.15) !important}
.main-header-menu .current-menu-item>.menu-link{background:rgba(255,255,255,.22) !important;box-shadow:inset 0 -3px 0 #b9f0d3}
.main-header-menu .sub-menu{background:#0b4f8a !important;border-radius:8px}
.ast-mobile-menu-trigger-minimal,.menu-toggle{color:#fff !important}
.ast-header-social-wrap,.ast-builder-social-element,.header-social-item{display:none !important}
.entry-title,.entry-content h1,.page-title{color:var(--bh-blue) !important;font-weight:700 !important}
.entry-header .entry-title:after{content:"";display:block;width:64px;height:4px;margin-top:10px;border-radius:2px;background:linear-gradient(90deg,var(--bh-blue2),var(--bh-green2))}
.entry-content h2,.entry-content h3,.entry-content h4{color:var(--bh-blue) !important}
.entry-content a:not(.wp-block-button__link){color:var(--bh-blue2) !important}
.entry-content a:not(.wp-block-button__link):hover{color:var(--bh-green) !important}
.ast-separate-container .ast-article-single,.ast-separate-container .ast-article-post,.ast-plain-container .entry-content>*:not(.alignfull){border-radius:12px}
.ast-separate-container .ast-article-single,.ast-separate-container .ast-article-post{background:#fff !important;border:1px solid var(--bh-line);box-shadow:0 6px 18px rgba(16,42,67,.08)}
.wp-block-button__link,.ast-button,.button,button,input[type=submit],.wp-block-search__button{background:linear-gradient(135deg,var(--bh-blue2),var(--bh-green)) !important;color:#fff !important;border:none !important;border-radius:8px !important;box-shadow:0 3px 10px rgba(21,101,192,.25)}
.wp-block-button__link:hover,.ast-button:hover,button:hover,input[type=submit]:hover{filter:brightness(1.08)}
.wp-block-table table,.entry-content table{border-radius:10px;overflow:hidden;border-collapse:collapse}
.wp-block-table th,.entry-content th{background:var(--bh-blue) !important;color:#fff !important}
.entry-content tr:nth-child(even) td{background:#f5f9fc}
.wp-block-cover,.wp-block-group.has-background{border-radius:12px}
blockquote,.wp-block-quote{border-left:5px solid var(--bh-green) !important;background:#fff;border-radius:8px;padding:14px 20px}
input[type=text],input[type=email],input[type=search],textarea{border:1px solid #c5d5e4 !important;border-radius:8px !important}
.site-footer,.site-below-footer-wrap,.site-primary-footer-wrap,.site-above-footer-wrap,.ast-small-footer{background:#0b2f4f !important;color:#cfe3f2 !important}
.site-footer a{color:#9fe0c0 !important}
```

```bash
sudo chown -R www-data:www-data /var/www/html/wp-content/mu-plugins
php -l /var/www/html/wp-content/mu-plugins/biohealth-diseinua.php
curl -sk https://192.168.20.10/ | grep -o "biohealth-diseinua.css[^'\"]*"
# biohealth-diseinua.css?ver=1797270825
```

## 4. Intraneta (LAN)

Intranetaren ostalari birtualak ([WAE](../02_WAE_IAW/#12-https-eta-apache)):

**HTTP (80)** — HTTPSra birbideratu, `/glpi` izan ezik (GLPI agenteek HTTP erabil dezaten):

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

**HTTPS (443)**:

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

**UpdraftPlus-en kopiak babestu** (`/etc/apache2/conf-available/updraft-deny.conf`, `a2enconf updraft-deny`):

```apache
<Directory /var/www/html/wp-content/updraft>
    Require all denied
</Directory>
```

**WordPress-en URLak** (`wp-config.php`):

```php
define('WP_HOME', 'https://intranet.biohealth.local');
define('WP_SITEURL', 'https://intranet.biohealth.local');
```

## 5. DNS zerbitzaria (BIND 9)

`www-dmz`-ek **BIND 9** du `biohealth.local` zonaren zerbitzari nagusi (*master*) gisa, eta `20.168.192.in-addr.arpa` alderantzizko zonarena.

### 5.1 Instalazioa

```bash
sudo apt install bind9 bind9utils dnsutils
sudo systemctl enable --now named
```

### 5.2 Zonen deklarazioa — `/etc/bind/named.conf.local`

```text
zone "biohealth.local" {
    type master;
    file "/etc/bind/db.biohealth.local";
};

zone "20.168.192.in-addr.arpa" {
    type master;
    file "/etc/bind/db.192.168.20";
};
```

### 5.3 Zona zuzena — `/etc/bind/db.biohealth.local`

```text
$TTL    604800
@       IN      SOA     ns1.biohealth.local. admin.biohealth.local. (
                        2026121401      ; Serial
                         604800         ; Refresh
                          86400         ; Retry
                        2419200         ; Expire
                         604800 )       ; Negative Cache TTL
;
@       IN      NS      ns1.biohealth.local.
ns1     IN      A       192.168.20.10
web     IN      A       192.168.10.4
www     IN      A       192.168.20.10
pfsense IN      A       192.168.20.254
intranet IN      A       192.168.10.4
```

| Erregistroa | Mota | Balioa | Funtzioa |
|---|---|---|---|
| `@` | SOA | ns1.biohealth.local. | Zonaren agintea; serie-zenbakia `AAAAHHEEnn` formatuan |
| `@` | NS | ns1.biohealth.local. | Zonaren izen-zerbitzaria |
| `ns1` | A | 192.168.20.10 | DNS zerbitzaria bera |
| `www` | A | 192.168.20.10 | Web publikoa |
| `web` | A | 192.168.10.4 | Intraneta (izen zaharra) |
| `intranet` | A | 192.168.10.4 | Intraneta |
| `pfsense` | A | 192.168.20.254 | Suebakia (DMZ interfazea) |

### 5.4 Alderantzizko zona — `/etc/bind/db.192.168.20`

```text
$TTL    604800
@       IN      SOA     ns1.biohealth.local. admin.biohealth.local. (
                        2026121401 ; Serial
                        604800     ; Refresh
                        86400      ; Retry
                        2419200    ; Expire
                        604800 )   ; Negative Cache TTL
@       IN      NS      ns1.biohealth.local.
10      IN      PTR     www.biohealth.local.
10      IN      PTR     ns1.biohealth.local.
254     IN      PTR     pfsense.biohealth.local.
```

PTR erregistroek IP → izena itzulpena egiten dute (adib. log-etan IPen ordez izenak ikusteko, edo posta-zerbitzarien egiaztapenetarako).

### 5.5 Egiaztatu eta kargatu

```bash
sudo named-checkconf                                                   # sintaxia
sudo named-checkzone biohealth.local /etc/bind/db.biohealth.local      # OK
sudo named-checkzone 20.168.192.in-addr.arpa /etc/bind/db.192.168.20   # OK
sudo rndc reload                                                       # server reload successful
```

> ⚠️ Zona-fitxategi bat aldatzen den bakoitzean, **serie-zenbakia handitu** behar da; bestela bigarren mailako zerbitzariek ez dute aldaketa jasoko.

### 5.6 DNS zerbitzariak sarean

| Sarea | DNS nagusia | Zonak |
|---|---|---|
| LAN | **DC01** (Windows Server, 192.168.10.100) | Active Directory-ri lotutako `biohealth.local` |
| DMZ | **www-dmz** (BIND 9, 192.168.20.10) | `biohealth.local` + `20.168.192.in-addr.arpa` |

## 6. SFTP zerbitzua (chroot)

### 6.1 Zergatik SFTP

| | FTP | **SFTP** |
|---|---|---|
| Zifratzea | ❌ Testu laua (pasahitzak barne) | ✅ SSH bidez zifratua |
| Atakak | 21 + datu-atakak | 22 bakarrik |
| Suebakia | Konplexua (modu aktiboa/pasiboa) | Erraza |
| Zerbitzu gehigarria | vsftpd / proftpd | Ez (OpenSSH) |

### 6.2 Diseinua

| Elementua | Balioa | Baimenak |
|---|---|---|
| Taldea | `sftpbezeroak` | — |
| Erabiltzailea | `sftpbiohealth` | Shell-ik gabe (`/usr/sbin/nologin`) |
| `/srv/sftp` | Oinarria | `root:root 755` |
| `/srv/sftp/sftpbiohealth` | **Chroot-a** (erabiltzailearen `/`) | `root:root 755` |
| `/srv/sftp/sftpbiohealth/fitxategiak` | Idazteko karpeta | `sftpbiohealth:sftpbezeroak 750` |

> OpenSSH-ren arauak: chroot karpeta eta haren **goiko karpeta guztiak `root`-enak** izan behar dira eta beste inork ezin du haietan idatzi. Horregatik erabiltzaileak azpikarpeta batean (`fitxategiak/`) idazten du.

### 6.3 Erabiltzailea eta karpetak sortu

```bash
# Babeskopia
cp -p /etc/ssh/sshd_config /root/sshd_config.bak-20261214

# Taldea eta erabiltzailea (shell-ik gabe, home-a chroot barruan)
groupadd -f sftpbezeroak
useradd -M -d /srv/sftp/sftpbiohealth -s /usr/sbin/nologin -g sftpbezeroak sftpbiohealth
passwd sftpbiohealth

# Karpeten egitura eta baimenak
mkdir -p /srv/sftp/sftpbiohealth/fitxategiak
chown root:root /srv/sftp /srv/sftp/sftpbiohealth
chmod 755 /srv/sftp /srv/sftp/sftpbiohealth
chown sftpbiohealth:sftpbezeroak /srv/sftp/sftpbiohealth/fitxategiak
chmod 750 /srv/sftp/sftpbiohealth/fitxategiak
```

```text
$ ls -ld /srv/sftp /srv/sftp/sftpbiohealth /srv/sftp/sftpbiohealth/fitxategiak
drwxr-xr-x 3 root          root         4096 dic 14 17:29 /srv/sftp
drwxr-xr-x 3 root          root         4096 dic 14 17:29 /srv/sftp/sftpbiohealth
drwxr-x--- 2 sftpbiohealth sftpbezeroak 4096 dic 14 17:29 /srv/sftp/sftpbiohealth/fitxategiak
$ id sftpbiohealth
uid=1001(sftpbiohealth) gid=1001(sftpbezeroak) groups=1001(sftpbezeroak)
```

### 6.4 OpenSSH konfigurazioa

```text
# /etc/ssh/sshd_config  (aldatutako lerroak)
Subsystem sftp internal-sftp

# BioHealth: SFTP erabiltzaileak bere karpetan giltzapetuta (chroot)
Match Group sftpbezeroak
    ChrootDirectory /srv/sftp/%u
    ForceCommand internal-sftp -l INFO
    AllowTcpForwarding no
    X11Forwarding no
    PermitTunnel no
```

| Direktiba | Funtzioa |
|---|---|
| `Subsystem sftp internal-sftp` | SSHren barneko SFTP zerbitzaria (chroot barruan kanpoko binariorik behar ez duena) |
| `Match Group sftpbezeroak` | Ondorengo arauak talde honetako erabiltzaileei bakarrik |
| `ChrootDirectory /srv/sftp/%u` | `%u` = erabiltzaile-izena → bakoitza bere karpetan |
| `ForceCommand internal-sftp -l INFO` | SFTP bakarrik (ez shell, ez komandorik) + logak INFO mailan |
| `AllowTcpForwarding no` | Tunel TCPrik ez |
| `X11Forwarding no` / `PermitTunnel no` | X11 eta tun gailurik ez |

```bash
sshd -t && systemctl reload ssh && echo SSHD_OK
# SSHD_OK
```

Erabiltzaile berriak gehitzeko, nahikoa da taldean sartzea eta haren karpeta sortzea:

```bash
useradd -M -d /srv/sftp/BERRIA -s /usr/sbin/nologin -g sftpbezeroak BERRIA
mkdir -p /srv/sftp/BERRIA/fitxategiak && chown root:root /srv/sftp/BERRIA
chown BERRIA:sftpbezeroak /srv/sftp/BERRIA/fitxategiak && chmod 750 /srv/sftp/BERRIA/fitxategiak
```

### 6.5 Erabilera (espero den portaera)

```text
$ sftp sftpbiohealth@192.168.20.10
sftp> pwd          # "/" → benetan /srv/sftp/sftpbiohealth
sftp> ls           # fitxategiak
sftp> cd fitxategiak
sftp> put txostena.pdf
sftp> cd /etc      # ezin da chroot-etik irten

$ ssh sftpbiohealth@192.168.20.10
This service allows sftp connections only.
```

FileZilla-rekin: *Ostalaria* `sftp://192.168.20.10`, *Ataka* `22`.

## 7. Suebakia (UFW)

```text
$ ufw status
Status: active

To                         Action      From
--                         ------      ----
OpenSSH                    ALLOW       Anywhere
Apache Full                ALLOW       Anywhere
10000/tcp                  ALLOW       Anywhere
53                         ALLOW       Anywhere
OpenSSH (v6)               ALLOW       Anywhere (v6)
Apache Full (v6)           ALLOW       Anywhere (v6)
10000/tcp (v6)             ALLOW       Anywhere (v6)
53 (v6)                    ALLOW       Anywhere (v6)
```

| Araua | Zerbitzua |
|---|---|
| OpenSSH | SSH / SFTP (22) |
| Apache Full | HTTP 80 + HTTPS 443 |
| 10000/tcp | Webmin |
| 53 | DNS |

```bash
ufw allow OpenSSH
ufw allow "Apache Full"
ufw allow 53
ufw allow 10000/tcp
ufw enable
```

Entzuten ari diren zerbitzuak:

```text
$ ss -tlnp | grep -E ':(80|443|22|53) '
LISTEN 0 10   192.168.20.10:53  0.0.0.0:*  users:(("named",...))
LISTEN 0 10       127.0.0.1:53  0.0.0.0:*  users:(("named",...))
LISTEN 0 128        0.0.0.0:22  0.0.0.0:*  users:(("sshd",...))
LISTEN 0 511              *:443       *:*  users:(("apache2",...))
LISTEN 0 511              *:80        *:*  users:(("apache2",...))
```

## 8. Egiaztapenak

### 8.1 Web publikoa

```text
$ curl -s  -o /dev/null -w "%{http_code} %{redirect_url}\n" http://192.168.20.10/
301 https://192.168.20.10/
$ curl -sk -o /dev/null -w "%{http_code}\n" https://192.168.20.10/
200
$ curl -sk -o /dev/null -w "%{http_code}\n" https://192.168.20.10/wp-content/mu-plugins/biohealth-diseinua.css
200
```

### 8.2 Intraneta

```text
$ curl -s  -o /dev/null -w "%{http_code} %{redirect_url}\n" http://intranet.biohealth.local/
301 https://intranet.biohealth.local/
$ curl -s  -o /dev/null -w "%{http_code}\n" http://intranet.biohealth.local/glpi/
200
$ curl -sk -o /dev/null -w "%{http_code}\n" https://intranet.biohealth.local/
200
```

### 8.3 DNS

```text
$ dig +short @192.168.20.10 www.biohealth.local
192.168.20.10
$ dig +short @192.168.20.10 intranet.biohealth.local
192.168.10.4
$ dig +short @192.168.20.10 -x 192.168.20.10
www.biohealth.local.
ns1.biohealth.local.
```

### 8.4 SFTP

```text
$ sshd -t && echo OK
OK
$ grep -E "^Subsystem|^Match|Chroot|ForceCommand" /etc/ssh/sshd_config
Subsystem sftp internal-sftp
Match Group sftpbezeroak
    ChrootDirectory /srv/sftp/%u
    ForceCommand internal-sftp -l INFO
```

## 9. Arazoen ebazpena

| Arazoa | Kausa | Konponbidea |
|---|---|---|
| Intranetean *"Ez da segurua"*, ziurtagiria zuzena izan arren | WordPress-ek `http://` URLak sortzen zituen (`WP_HOME` / `WP_SITEURL` `wp-config.php`-n) eta 80 atakak ez zuen birbideratzen | `wp-config.php` → `https://` + 301 birbideratzea Apache-n |
| GLPIk ezin zuen LDAPrekin konektatu | Direktorioa `192.168.10.1`-era (Windows Server zaharra) zegoen | `glpi_authldaps.host` → `192.168.10.100` |
| UpdraftPlus-en kopiak webetik deskarga zitezkeen (200) | Apache-k ez ditu `.htaccess` fitxategiak aplikatzen | `updraft-deny.conf` → 403 |
| DMZ webean abisua `www.biohealth.local` erabiliz | DMZko ziurtagiriak IPa bakarrik du SAN-en | `https://192.168.20.10` erabili; ziurtagiri berria eskatu (10. atala) |
| Izenak ez dira ebazten DC01 itzalita dagoenean | LANeko DNS nagusia Windows Server da | DMZko BIND 9 bigarren DNS gisa bezeroetan |

## 10. Hobekuntzak

| Arloa | Proposamena |
|---|---|
| DMZ ziurtagiria | pfSense-n berria sortu: SAN = `DNS:www.biohealth.local` + `IP:192.168.20.10`; WordPress `https://www.biohealth.local`-era aldatu |
| Apache gogortzea | `ServerTokens Prod`, `ServerSignature Off`, `SSLProtocol -all +TLSv1.2 +TLSv1.3`, HSTS goiburua (`Header always set Strict-Transport-Security "max-age=31536000"`) |
| DNS | LANeko alderantzizko zona (`10.168.192.in-addr.arpa`) eta DC01-ekin zona-transferentzia (bigarren mailako zerbitzaria) |
| SFTP | Gako publikoen bidezko autentifikazioa (`PasswordAuthentication no` taldearentzat) eta `fail2ban` |
| UFW | 10000/tcp (Webmin) LANetik bakarrik onartu |

[⬅ Hasierara itzuli](../)
