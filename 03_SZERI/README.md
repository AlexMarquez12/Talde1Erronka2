# 03 · SZERI — Sareko zerbitzuak eta Internet

**Arduraduna:** Alex Marquez · **Zerbitzariak:** `www-dmz` (192.168.20.10, DMZ) eta `intranet` (192.168.10.4, LAN)

[⬅ Hasierara itzuli](../)

---

## Aurkibidea

1. [Topologia eta bi webguneak](#1-topologia-eta-bi-webguneak)
2. [Ziurtagiriak eta CA](#2-ziurtagiriak-eta-ca)
3. [Web publikoa (DMZ)](#3-web-publikoa-dmz)
4. [Intraneta (LAN)](#4-intraneta-lan)
5. [DNS zerbitzaria (bind9)](#5-dns-zerbitzaria-bind9)
6. [SFTP zerbitzua (chroot)](#6-sftp-zerbitzua-chroot)
7. [Suebakia (UFW)](#7-suebakia-ufw)
8. [Egiaztapenak](#8-egiaztapenak)
9. [Arazoak eta hobekuntzak](#9-arazoak-eta-hobekuntzak)

---

## 1. Topologia eta bi webguneak

BioHealth-ek **bi webgune** ditu, sare desberdinetan:

| Webgunea | Zerbitzaria | Sarea | Nork ikusten du |
|---|---|---|---|
| **Web publikoa** (WordPress) | `www-dmz` · 192.168.20.10 | DMZ (192.168.20.0/24) | Edonork (Internetetik pfSense bidez) |
| **Intraneta** (WordPress + GLPI) | `intranet` · 192.168.10.4 | LAN (192.168.10.0/24) | Langileak bakarrik |

Web publikoa DMZn dago: norbaitek erasotzen badu, ezin du LANera zuzenean sartu (pfSense-k DMZ → LAN trafikoa mugatzen du).

## 2. Ziurtagiriak eta CA

Bi webguneek **HTTPS** erabiltzen dute, `fw01` pfSense-ko **CA-pfsense** autoritate ziurtagiri-emaileak sinatutako ziurtagiriekin. Bezeroek CA-pfsense konfiantzazko erro-ziurtagiri gisa instalatuta dute, eta horregatik ez da abisurik agertzen.

| Ziurtagiria | Fitxategia | Subject / SAN | Emailea |
|---|---|---|---|
| Intraneta | `/etc/ssl/certs/intranet.crt` | `DNS:intranet.biohealth.local`, `IP:192.168.10.4` | CA-pfsense |
| DMZ | `/etc/ssl/certs/biohealth-dmz.crt` | `IP:192.168.20.10` | CA-pfsense |

```text
$ openssl x509 -in /etc/ssl/certs/biohealth-dmz.crt -noout -subject -issuer -enddate -ext subjectAltName
subject=CN = 192.168.20.10
issuer=CN = CA-pfsense
notAfter=Dec  1 07:54:01 2036 GMT
X509v3 Subject Alternative Name:
    IP Address:192.168.20.10
```

> ℹ️ Nabigatzaileek ziurtagiriaren **SAN** eremua egiaztatzen dute: helbide-barran idatzitako izenak edo IPak SAN-en egon behar du. Horregatik, DMZko web publikora `https://192.168.20.10` bidez sartzen da (ikus 9. atala).

## 3. Web publikoa (DMZ)

### 3.1 Apache ostalari birtualak

```apache
# /etc/apache2/sites-available/000-default.conf  → HTTP beti HTTPSra
<VirtualHost *:80>
    ServerAdmin webmaster@localhost
    DocumentRoot /var/www/html
    ServerName www.biohealth.local
    RewriteEngine On
    RewriteRule ^/(.*)$ https://192.168.20.10/$1 [R=301,L]
</VirtualHost>
```

```apache
# /etc/apache2/sites-available/default-ssl.conf
<VirtualHost _default_:443>
    DocumentRoot /var/www/html
    SSLEngine on
    SSLCertificateFile    /etc/ssl/certs/biohealth-dmz.crt
    SSLCertificateKeyFile /etc/ssl/private/biohealth-dmz.key
</VirtualHost>
```

- Moduluak: `ssl`, `rewrite` (`a2enmod ssl rewrite`).
- Protokoloak: `SSLProtocol all -SSLv3` (SSLv3 desgaituta).

### 3.2 WordPress publikoa

- Datu-basea lokala: `wordpress_dmz` (erabiltzailea `wp_dmz_user@localhost`), LANeko datu-baseetara sarbiderik gabe.
- `siteurl` / `home` → `https://192.168.20.10` (`wp search-replace` bidez eguneratua, 9 aldaketa).
- **Diseinu korporatibo bera** intranetarekin: `wp-content/mu-plugins/biohealth-diseinua.php` + `.css` (urdina + berdea, CSS lokala, kanpo-mendekotasunik gabe). *Must-use* plugina denez, ezin da panel bidez desaktibatu.

## 4. Intraneta (LAN)

```apache
# 192.168.10.4 · /etc/apache2/sites-available/000-default.conf
<VirtualHost *:80>
    DocumentRoot /var/www/html
    ServerName intranet.biohealth.local
    RewriteEngine On
    RewriteCond %{REQUEST_URI} !^/glpi        # GLPI agenteentzat HTTP mantendu
    RewriteRule ^/(.*)$ https://intranet.biohealth.local/$1 [R=301,L]
</VirtualHost>
```

- `default-ssl.conf` (443): `intranet.crt` / `intranet.key`.
- `wp-config.php`: `WP_HOME` / `WP_SITEURL` = `https://intranet.biohealth.local` (lehen `http://` zegoen, eta horregatik nabigatzaileak *"Ez da segurua"* erakusten zuen).
- Xehetasun gehiago: [WAE](../02_WAE_IAW/).

## 5. DNS zerbitzaria (bind9)

`www-dmz`-ek **bind9** du, `biohealth.local` zonaren zerbitzari nagusi (master) gisa.

### 5.1 Zona zuzena

```text
; /etc/bind/db.biohealth.local
$TTL    604800
@       IN      SOA     ns1.biohealth.local. admin.biohealth.local. (
                        2026121401 ; Serial
                        604800     ; Refresh
                        86400      ; Retry
                        2419200    ; Expire
                        604800 )   ; Negative Cache TTL
@        IN  NS  ns1.biohealth.local.
ns1      IN  A   192.168.20.10
www      IN  A   192.168.20.10
web      IN  A   192.168.10.4
intranet IN  A   192.168.10.4
pfsense  IN  A   192.168.20.254
```

### 5.2 Alderantzizko zona

```text
; /etc/bind/db.192.168.20
@     IN  NS   ns1.biohealth.local.
10    IN  PTR  www.biohealth.local.
10    IN  PTR  ns1.biohealth.local.
254   IN  PTR  pfsense.biohealth.local.
```

```text
// /etc/bind/named.conf.local
zone "biohealth.local" {
    type master;
    file "/etc/bind/db.biohealth.local";
};
zone "20.168.192.in-addr.arpa" {
    type master;
    file "/etc/bind/db.192.168.20";
};
```

Egiaztapena eta kargatzea: `named-checkconf`, `named-checkzone`, `rndc reload`.

> LANean, DNS nagusia **DC01** da (Windows Server, 192.168.10.100, Active Directory-ri lotua). DMZko bind9-k DMZko bezeroei ematen die zerbitzua eta `intranet` izena ere ebazten du.

## 6. SFTP zerbitzua (chroot)

Fitxategiak modu seguruan trukatzeko, **SFTP** erabiltzen da (SSH gainean, zifratua). Erabiltzaileak **bere karpetan giltzapetuta** daude (*chroot*): ezin dute zerbitzariaren gainerako fitxategi-sistema ikusi, eta ez dute shell-ik.

| Elementua | Balioa |
|---|---|
| Taldea | `sftpbezeroak` |
| Erabiltzailea | `sftpbiohealth` (shell: `/usr/sbin/nologin`) |
| Chroot karpeta | `/srv/sftp/sftpbiohealth` (jabea `root`, 755) |
| Idazteko karpeta | `/srv/sftp/sftpbiohealth/fitxategiak` (jabea `sftpbiohealth`, 750) |

```bash
groupadd sftpbezeroak
useradd -M -d /srv/sftp/sftpbiohealth -s /usr/sbin/nologin -g sftpbezeroak sftpbiohealth
passwd sftpbiohealth
mkdir -p /srv/sftp/sftpbiohealth/fitxategiak
chown root:root /srv/sftp /srv/sftp/sftpbiohealth && chmod 755 /srv/sftp /srv/sftp/sftpbiohealth
chown sftpbiohealth:sftpbezeroak /srv/sftp/sftpbiohealth/fitxategiak && chmod 750 /srv/sftp/sftpbiohealth/fitxategiak
```

```text
# /etc/ssh/sshd_config
Subsystem sftp internal-sftp

Match Group sftpbezeroak
    ChrootDirectory /srv/sftp/%u
    ForceCommand internal-sftp -l INFO
    AllowTcpForwarding no
    X11Forwarding no
    PermitTunnel no
```

`sshd -t && systemctl reload ssh` → konfigurazioa egiaztatu eta kargatu.

> Chroot-a funtziona dezan, chroot karpeta eta haren goiko karpeta guztiak `root`-enak izan behar dira eta beste inork ezin du haietan idatzi. Horregatik erabiltzaileak `fitxategiak/` azpikarpetan bakarrik idatz dezake.

Erabilera bezero batetik (FileZilla edo komando-lerroa):

```text
$ sftp sftpbiohealth@192.168.20.10
sftp> pwd        # "/" ikusten du, baina benetan /srv/sftp/sftpbiohealth da
sftp> ls         # fitxategiak karpeta bakarrik
sftp> cd /etc    # ezin da chroot-etik irten
```

## 7. Suebakia (UFW)

`www-dmz`-en UFW aktibatuta dago, beharrezko zerbitzuak bakarrik irekita:

```text
To            Action  From
OpenSSH       ALLOW   Anywhere      # SSH / SFTP
Apache Full   ALLOW   Anywhere      # 80, 443
10000/tcp     ALLOW   Anywhere      # Webmin
53            ALLOW   Anywhere      # DNS
```

## 8. Egiaztapenak

```text
# DMZ web
$ curl -s  -o /dev/null -w "%{http_code} %{redirect_url}" http://192.168.20.10/
301 https://192.168.20.10/
$ curl -sk -o /dev/null -w "%{http_code}" https://192.168.20.10/
200

# DNS
$ dig +short @192.168.20.10 www.biohealth.local
192.168.20.10
$ dig +short @192.168.20.10 intranet.biohealth.local
192.168.10.4
$ dig +short @192.168.20.10 -x 192.168.20.10
www.biohealth.local.
ns1.biohealth.local.

# SSH konfigurazioa
$ sshd -t && echo OK
OK
```

## 9. Arazoak eta hobekuntzak

| Arazoa | Kausa | Konponbidea |
|---|---|---|
| Intranetean *"Ez da segurua"* | WordPress-ek `http://` URLak sortzen zituen (`wp-config.php`) eta 80 atakak ez zuen birbideratzen | `WP_HOME`/`WP_SITEURL` HTTPSra + 301 birbideratzea |
| DMZ webean abisua `www.biohealth.local` erabiliz | Ziurtagiriak IPa bakarrik du SAN-en | `https://192.168.20.10` erabili; **hobekuntza:** pfSense-n ziurtagiri berria sortu SAN = `DNS:www.biohealth.local` + `IP:192.168.20.10` |
| Izenak ez dira ebazten DC01 itzalita dagoenean | LANeko DNS nagusia Windows Server da | DMZko bind9-k ere ebazten ditu `www` eta `intranet`; bigarren DNS gisa konfigura daiteke bezeroetan |

Beste hobekuntza batzuk: `ServerTokens Prod` eta `ServerSignature Off` (Apacheren bertsioa ezkutatzeko), HSTS goiburua, eta TLS 1.2+ bakarrik onartzea.
