# 03 · SZERI — Sareko zerbitzuak eta Internet

> **Arduraduna:** Alex Marquez
> **Zerbitzaria:** `www-dmz` (Web_DMZ · Ubuntu 20.04 · `192.168.20.10`)
> **Bezeroa:** BezeroDMZ (Windows 11 · DMZ sarea)

[⬅ Hasierara itzuli](../README.md)

| Zerbitzua | Softwarea | Ataka | Egoera |
|---|---|---|---|
| 🌐 Web publikoa | Apache 2.4 + WordPress (Astra) | 80 → **443** | ✅ HTTPS, ziurtagiri baliozkoa |
| 🔐 Ziurtagiriak | CA-pfsense (pfSense) | — | ✅ Bezeroetan konfiantzazkoa |
| 📒 DNS | BIND 9 | 53 | ✅ Zona zuzena + alderantzizkoa |
| 📁 SFTP | OpenSSH (`internal-sftp`, chroot) | 22 | ✅ FileZilla-rekin probatua |
| 🧱 Suebakia | UFW + pfSense | — | ✅ DMZ → LAN blokeatuta |

---

## Aurkibidea

1. [Topologia](#1-topologia)
2. [Ziurtagiriak (HTTPS)](#2-ziurtagiriak-https)
3. [Web publikoa (DMZ)](#3-web-publikoa-dmz)
4. [DNS zerbitzaria (BIND 9)](#4-dns-zerbitzaria-bind-9)
5. [SFTP zerbitzua + FileZilla](#5-sftp-zerbitzua--filezilla)
6. [Suebakia](#6-suebakia)
7. [Egiaztapenen laburpena](#7-egiaztapenen-laburpena)
8. [Arazoen ebazpena](#8-arazoen-ebazpena)
9. [Hobekuntzak](#9-hobekuntzak)
10. [Kodea](#10-kodea)

---

## 1. Topologia

```
                         Internet
                            │
                   ┌────────┴────────┐
                   │  fw01 · pfSense │  suebakia + CA-pfsense
                   └───┬─────────┬───┘
     LAN 192.168.10.0/24│         │DMZ 192.168.20.0/24
   ┌────────────────────┘         └──────────────────────┐
   │                                                     │
┌──┴──────────────┐ ┌─────────────────┐   ┌──────────────┴───────┐
│ db01      .10.3 │ │ intranet  .10.4 │   │ www-dmz       .20.10 │
│ MariaDB/MongoDB │ │ Apache · GLPI   │   │ Apache+WP · BIND 9   │
└─────────────────┘ └─────────────────┘   │ SFTP chroot · UFW    │
┌─────────────────┐ ┌─────────────────┐   └──────────────────────┘
│ DC01    .10.100 │ │ jfbkasgfle (LAN)│   ┌──────────────────────┐
│ AD · DNS        │ │ bezeroa         │   │ BezeroDMZ     .20.32 │
└─────────────────┘ └─────────────────┘   └──────────────────────┘
```

| Sarea | Tartea | Zer dago | Internetetik ikusgai? |
|---|---|---|---|
| **LAN** | 192.168.10.0/24 | Datu-baseak, intranet, AD | ❌ Ez |
| **DMZ** | 192.168.20.0/24 | Web publikoa, DNS, SFTP | ✅ Bai (pfSense bidez) |

**Zergatik DMZ bat?** Web publikoa Internetera irekita dago, beraz erasotua izateko arriskurik handiena du. Sare bereizi batean jarrita, norbaitek web zerbitzaria konprometitzen badu ere, **ezin du LANera salto egin**: pfSense-k DMZ → LAN trafikoa blokeatzen du. Horregatik web publikoak bere datu-base lokala du (`wordpress_dmz`), LANeko db01 erabili gabe.

Zerbitzaria eta haren zerbitzuak martxan:

![Zerbitzaria](irudiak/s01_zerbitzaria.png)
*`www-dmz`: IPa 192.168.20.10 eta bost zerbitzuak aktibo (apache2, named, ssh, ufw, mariadb).*

Isolamenduaren proba — DMZtik ezin da LANeko intranetera edo datu-baseetara iritsi:

![DMZ eta LAN isolamendua](irudiak/s12_dmz_lan_isolamendua.png)
*Intraneta (10.4:443), MariaDB (10.3:3306) eta MongoDB (10.3:27017) → denbora-muga. DMZko weba → 200.*

---

## 2. Ziurtagiriak (HTTPS)

### 2.1 Nola funtzionatzen du

```
CA-pfsense  (erro-ziurtagiria, pfSense-n sortua)
 ├── biohealth-dmz.crt   →  IP:192.168.20.10            (web publikoa)
 └── intranet.crt        →  DNS:intranet.biohealth.local (intraneta)
                            IP:192.168.10.4
```

1. **CA sortu** pfSense-n: *System → Cert. Manager → CAs → Add* → `CA-pfsense` (10 urte).
2. **Zerbitzariaren ziurtagiria** CA horrekin sinatu: *Certificates → Add → Server Certificate*, **SAN** eremuan zerbitzariaren IPa/izena.
3. `.crt` eta `.key` zerbitzarira kopiatu:

```bash
sudo cp biohealth-dmz.crt /etc/ssl/certs/
sudo cp biohealth-dmz.key /etc/ssl/private/
sudo chmod 600 /etc/ssl/private/biohealth-dmz.key    # gakoa root-ek bakarrik irakur dezake
```

4. **CA-pfsense bezeroetan instalatu** *Konfiantzazko erro-ziurtagiri-emaileak* biltegian → nabigatzaileak ez du abisurik ematen.

> ℹ️ Nabigatzaileek **SAN** eremua begiratzen dute, ez CN-a. Helbide-barran idatzitakoak (IPa edo izena) SAN-en egon behar du.

### 2.2 Zerbitzarian

![DMZko ziurtagiria](irudiak/s03_ziurtagiria_dmz.png)
*Jaulkitzailea `CA-pfsense`, SAN = `192.168.20.10`, 2036ra arte baliozkoa. Gakoa `600` baimenekin. Konexioak **TLS 1.3** erabiltzen du.*

### 2.3 Bezeroan

CA-pfsense Windows-en erro-biltegian dago:

![CA konfiantzazkoa](irudiak/c09_ca_konfiantzazkoa.png)
*`certutil -store root CA-pfsense` → "Entidades de certificación raíz de confianza".*

Ondorioz, web publikoa **abisurik gabe** irekitzen da:

![Konexio segurua](irudiak/c01_web_dmz_segurua.png)
*"La conexión es segura".*

| Ziurtagiriaren datuak | Ziurtagiri-katea |
|---|---|
| ![Ziurtagiria nabigatzailean](irudiak/c02_ziurtagiria_dmz_nabigatzailean.png) | ![Ziurtagiri-katea](irudiak/c03_ziurtagiri_katea.png) |
| Emisorea CA-pfsense, 2026-12-04 → 2036-12-01 | Hierarkia: `CA-pfsense` → `192.168.20.10` |

### 2.4 Intraneta (LAN)

Intranetak ziurtagiri propioa du (`intranet.crt`, SAN = `intranet.biohealth.local` + `192.168.10.4`) eta bera ere HTTPSra birbideratzen du. Xehetasunak [WAE atalean](../02_WAE_IAW/README.md).

![Intranetaren ziurtagiria](irudiak/c10_intranet_ziurtagiria.png)
*LANeko bezeroan (jfbkasgfle): `intranet.biohealth.local` konexio segurua, CA-pfsense-k sinatua, 2036ra arte. CN-ak akats tipografiko bat du (`intfranet`), baina nabigatzaileak SAN-a begiratzen duenez (`intranet.biohealth.local` barne) ez du eraginik.*

---

## 3. Web publikoa (DMZ)

![Web publikoa](irudiak/c00_web_publikoa.png)
*BioHealth-en web publikoa (WordPress + Astra) BezeroDMZ-tik ikusita.*

### 3.1 Instalazioa

```bash
sudo apt install apache2 mariadb-server php libapache2-mod-php php-mysql
sudo a2enmod ssl rewrite          # HTTPS eta birbideratzeak
sudo a2ensite default-ssl         # 443 ataka
sudo systemctl reload apache2
```

### 3.2 Ostalari birtualak

| Fitxategia | Ataka | Zer egiten du |
|---|---|---|
| [`dmz-000-default.conf`](kodea/dmz-000-default.conf) | 80 | Dena **301**-ekin HTTPSra |
| [`dmz-default-ssl.conf`](kodea/dmz-default-ssl.conf) | 443 | TLS + CA-pfsense-ren ziurtagiria |

```apache
# 80 → 443
RewriteEngine On
RewriteRule ^/(.*)$ https://192.168.20.10/$1 [R=301,L]

# 443
SSLEngine on
SSLCertificateFile    /etc/ssl/certs/biohealth-dmz.crt
SSLCertificateKeyFile /etc/ssl/private/biohealth-dmz.key
```

![Apache ostalariak](irudiak/s02_apache_vhost.png)
*Bi ostalariak, `Syntax OK` eta `ssl` + `rewrite` moduluak gaituta.*

### 3.3 Probak

![HTTP eta HTTPS probak](irudiak/s04_http_https_probak.png)
*`http://` → **301** `https://`-ra (bidea mantenduz); `https://` → **200**, orriaren izenburua `Biohealth-WebD`.*

### 3.4 WordPress

| Ezarpena | Balioa |
|---|---|
| Datu-basea | `wordpress_dmz` (lokala, `localhost`) |
| Gunearen izena | Biohealth-WebD |
| URLa | `https://192.168.20.10` |
| Gaia | Astra |
| Diseinua | `mu-plugins/biohealth-diseinua` (intranetaren kolore berak, CSS lokala) |

URLak HTTPSra pasatzeko WP-CLI erabili zen (aurretik babeskopia eginda):

```bash
mysqldump wordpress_dmz > /root/wordpress_dmz_pre_https.sql
sudo -u www-data wp --path=/var/www/html search-replace \
     'http://192.168.20.10' 'https://192.168.20.10' --skip-columns=guid
```

![WordPress](irudiak/s05_wordpress.png)
*WP-CLI bidez (`$W` = `sudo -u www-data wp --path=/var/www/html`): URLa HTTPS, Astra gaia, WordPress 7.2, diseinu-plugina eta datu-base lokala.*

> 💡 Diseinua **must-use plugin** batean dago: automatikoki kargatzen da, ezin da paneletik desaktibatu eta ez du gaia aldatzen. Google Fonts-en loturak ere kentzen ditu (ez da kanpora ezer deskargatzen).

---

## 4. DNS zerbitzaria (BIND 9)

`www-dmz`-ek `biohealth.local` zona kudeatzen du DMZrako (LANean DC01 da DNS nagusia).

### 4.1 Instalazioa eta zonak

```bash
sudo apt install bind9 bind9utils dnsutils
```

| Fitxategia | Edukia |
|---|---|
| [`named.conf.local`](kodea/named.conf.local) | Bi zonen deklarazioa (`type master`) |
| [`db.biohealth.local`](kodea/db.biohealth.local) | Zona zuzena (izena → IP) |
| [`db.192.168.20`](kodea/db.192.168.20) | Alderantzizko zona (IP → izena) |

![DNS zonak](irudiak/s06_dns_zonak.png)
*Hiru fitxategiak: zonen deklarazioa, zona zuzena eta alderantzizkoa.*

| Erregistroa | Mota | Balioa | Zertarako |
|---|---|---|---|
| `@` | SOA / NS | `ns1.biohealth.local.` | Zonaren agintea |
| `ns1` | A | 192.168.20.10 | DNS zerbitzaria |
| `www` | A | 192.168.20.10 | Web publikoa |
| `intranet` / `web` | A | 192.168.10.4 | Intraneta |
| `pfsense` | A | 192.168.20.254 | Suebakia |
| `10` | PTR | `www` / `ns1` | Alderantzizkoa |
| `254` | PTR | `pfsense` | Alderantzizkoa |

### 4.2 Egiaztapena

```bash
sudo named-checkconf
sudo named-checkzone biohealth.local /etc/bind/db.biohealth.local
sudo rndc reload
```

![DNS probak](irudiak/s07_dns_probak.png)
*Sintaxia OK, bi zonak kargatuta (serial 2026121401) eta `dig` kontsultek erantzun zuzena.*

Bezeroan ere:

![DNS bezeroan](irudiak/c08_dns_bezeroan.png)
*`nslookup` BezeroDMZ-tik: `www` → .20.10, `intranet` → .10.4, eta alderantzizkoa.*

> ⚠️ Zona-fitxategia aldatzen den bakoitzean **serie-zenbakia handitu** behar da (`AAAAHHEEnn`).

---

## 5. SFTP zerbitzua + FileZilla

### 5.1 Zergatik SFTP eta ez FTP

| | FTP | **SFTP** |
|---|---|---|
| Zifratzea | ❌ Testu laua (pasahitzak ere) | ✅ SSH bidez |
| Atakak | 21 + datu-atakak | **22** bakarrik |
| Suebakia | Konplexua (aktibo/pasibo) | Erraza |
| Software gehigarria | vsftpd / proftpd | Ez (OpenSSH) |

### 5.2 Diseinua

```
/srv/sftp                         root:root           755
└── sftpbiohealth                 root:root           755   ← chroot (erabiltzailearen "/")
    └── fitxategiak               sftpbiohealth:sftpbezeroak  750   ← hemen idazten du
```

- Taldea: `sftpbezeroak` · Erabiltzailea: `sftpbiohealth`, **shell-ik gabe** (`/usr/sbin/nologin`).
- OpenSSH-ren araua: chroot karpeta eta haren gurasoak **root-enak** izan behar dira eta inork ezin du idatzi → horregatik `fitxategiak/` azpikarpeta.

```bash
groupadd -f sftpbezeroak
useradd -M -d /srv/sftp/sftpbiohealth -s /usr/sbin/nologin -g sftpbezeroak sftpbiohealth
passwd sftpbiohealth

mkdir -p /srv/sftp/sftpbiohealth/fitxategiak
chown root:root /srv/sftp /srv/sftp/sftpbiohealth
chmod 755       /srv/sftp /srv/sftp/sftpbiohealth
chown sftpbiohealth:sftpbezeroak /srv/sftp/sftpbiohealth/fitxategiak
chmod 750 /srv/sftp/sftpbiohealth/fitxategiak
```

![SFTP erabiltzailea](irudiak/s08_sftp_erabiltzailea.png)
*Taldea, erabiltzailea (`nologin` shell-a) eta karpeten jabeak/baimenak.*

### 5.3 OpenSSH konfigurazioa

[`sshd_sftp.conf`](kodea/sshd_sftp.conf) (`/etc/ssh/sshd_config`-en amaieran):

```
Subsystem sftp internal-sftp

Match Group sftpbezeroak
    ChrootDirectory /srv/sftp/%u
    ForceCommand internal-sftp -l INFO
    AllowTcpForwarding no
    X11Forwarding no
    PermitTunnel no
```

| Direktiba | Zertarako |
|---|---|
| `internal-sftp` | SSHren barneko SFTPa, chroot barruan binariorik behar ez duena |
| `Match Group sftpbezeroak` | Arauak talde honetakoei bakarrik |
| `ChrootDirectory /srv/sftp/%u` | Bakoitza bere karpetan giltzapetuta (`%u` = erabiltzailea) |
| `ForceCommand internal-sftp -l INFO` | SFTP bakarrik, shell-ik ez; logak INFO mailan |
| `AllowTcpForwarding` / `X11Forwarding` / `PermitTunnel no` | Tunelik ez |

```bash
sshd -t && systemctl reload ssh
```

![sshd konfigurazioa](irudiak/s09_sshd_config.png)
*Konfigurazioa, `SSHD_OK` eta sshd 22 atakan entzuten.*

### 5.4 FileZilla-rekin konektatu

**1. urratsa — Gune-kudeatzailea** (*Archivo → Gestor de sitios → Nuevo sitio*):

| Eremua | Balioa |
|---|---|
| Protokoloa | **SFTP - SSH File Transfer Protocol** |
| Zerbitzaria / Ataka | `192.168.20.10` / `22` |
| Sarbide modua | **Preguntar la contraseña** (pasahitza ez da gordetzen) |
| Erabiltzailea | `sftpbiohealth` |

![FileZilla gune-kudeatzailea](irudiak/c04_filezilla_gune_kudeatzailea.png)

**2. urratsa — Konektatu.** Erabiltzaileak `/` ikusten du, baina benetan `/srv/sftp/sftpbiohealth` da: `fitxategiak` karpeta bakarrik.

![FileZilla konektatuta](irudiak/c05_filezilla_konektatuta.png)
*"Directorio "/" listado correctamente" — chroot-aren barruan.*

**3. urratsa — Fitxategi bat igo** `fitxategiak/` karpetara (klik bikoitza fitxategian):

![FileZilla igoera](irudiak/c06_filezilla_igoera.png)
*"Transferencia correcta" — `astra-export.dat` (2.289 byte) igota.*

**4. urratsa — Chroot-a probatu.** `/etc` irekitzen saiatuta:

![FileZilla chroot](irudiak/c07_filezilla_chroot.png)
*`SSH_FX_NO_SUCH_FILE`: erabiltzaileak ez du sistemaren karpetarik ikusten.*

### 5.5 Zerbitzariaren aldetik

![SFTP zerbitzarian](irudiak/s11_sftp_zerbitzarian.png)
*Fitxategia `sftpbiohealth:sftpbezeroak` jabearekin heldu da, eta `auth.log`-ek BezeroDMZ-ren (192.168.20.32) saioak erregistratzen ditu.*

Eta SSH arrunta ez dago baimenduta (shell-ik ez):

![SSH ukatuta](irudiak/c11_ssh_ukatuta.png)
*`ssh` bidez sartzen saiatuta: "This service allows sftp connections only."*

### 5.6 Erabiltzaile berriak

```bash
useradd -M -d /srv/sftp/BERRIA -s /usr/sbin/nologin -g sftpbezeroak BERRIA
mkdir -p /srv/sftp/BERRIA/fitxategiak && chown root:root /srv/sftp/BERRIA
chown BERRIA:sftpbezeroak /srv/sftp/BERRIA/fitxategiak && chmod 750 /srv/sftp/BERRIA/fitxategiak
```

Taldean sartzearekin nahikoa da: `Match Group` arauak automatikoki aplikatzen zaizkio.

---

## 6. Suebakia

Bi mailatan:

| Maila | Non | Zer egiten du |
|---|---|---|
| **Sarea** | pfSense (fw01) | DMZ → LAN blokeatu (ikus [1. atala](#1-topologia)) |
| **Zerbitzaria** | UFW (www-dmz) | Behar diren atakak bakarrik ireki |

```bash
ufw default deny incoming
ufw allow OpenSSH          # 22  · SSH/SFTP
ufw allow "Apache Full"    # 80 + 443
ufw allow 53               # DNS
ufw allow 10000/tcp        # Webmin
ufw enable
```

![UFW](irudiak/s10_ufw.png)
*Sarrerako trafikoa ukatuta lehenetsiz; irekitako atakak bat datoz entzuten ari diren zerbitzuekin (sshd, named, apache2).*

---

## 7. Egiaztapenen laburpena

| # | Proba | Emaitza | Argazkia |
|---|---|---|---|
| 1 | `http://192.168.20.10` | ✅ 301 → https | [s04](irudiak/s04_http_https_probak.png) |
| 2 | `https://192.168.20.10` | ✅ 200, TLS 1.3 | [s03](irudiak/s03_ziurtagiria_dmz.png) · [s04](irudiak/s04_http_https_probak.png) |
| 3 | Ziurtagiria nabigatzailean | ✅ Segurua, CA-pfsense | [c01](irudiak/c01_web_dmz_segurua.png) · [c02](irudiak/c02_ziurtagiria_dmz_nabigatzailean.png) |
| 4 | Intranetaren ziurtagiria | ✅ Segurua | [c10](irudiak/c10_intranet_ziurtagiria.png) |
| 5 | DNS zuzena eta alderantzizkoa | ✅ | [s07](irudiak/s07_dns_probak.png) · [c08](irudiak/c08_dns_bezeroan.png) |
| 6 | SFTP konexioa (FileZilla) | ✅ | [c05](irudiak/c05_filezilla_konektatuta.png) |
| 7 | Fitxategia igo | ✅ | [c06](irudiak/c06_filezilla_igoera.png) · [s11](irudiak/s11_sftp_zerbitzarian.png) |
| 8 | Chroot-etik irten | ❌ Ezin (nahi bezala) | [c07](irudiak/c07_filezilla_chroot.png) |
| 9 | SSH shell-a | ❌ Ukatuta (nahi bezala) | [c11](irudiak/c11_ssh_ukatuta.png) |
| 10 | DMZ → LAN | ❌ Blokeatuta (nahi bezala) | [s12](irudiak/s12_dmz_lan_isolamendua.png) |

---

## 8. Arazoen ebazpena

| Arazoa | Kausa | Konponbidea |
|---|---|---|
| WordPress-ek `http://` loturak sortzen zituen HTTPS jarri ondoren | URLak datu-basean gordeta | `wp search-replace` (aurretik `mysqldump`) |
| Abisua `https://www.biohealth.local` erabiliz | DMZko ziurtagiriak IPa bakarrik du SAN-en | `https://192.168.20.10` erabili (ikus Hobekuntzak) |
| Izenak ez dira ebazten DC01 itzalita dagoenean | LANeko DNS nagusia Windows Server da | DMZko BIND 9 bigarren DNS gisa bezeroetan |
| Web publikoak Google Fonts kargatzen zituen | Astra gaia | mu-plugin-ak `preconnect` loturak kentzen ditu |

---

## 9. Hobekuntzak

| Arloa | Proposamena |
|---|---|
| Ziurtagiria | SAN-ean `DNS:www.biohealth.local` gehitu eta WordPress izenarekin erabili |
| Apache | `ServerTokens Prod`, `ServerSignature Off`, HSTS goiburua, TLS 1.2+ bakarrik |
| SFTP | Gako publikoen bidezko autentifikazioa eta `fail2ban` |
| DNS | DC01-ekin zona-transferentzia (bigarren mailako zerbitzaria) |
| UFW | Webmin (10000) LANetik bakarrik onartu |

---

## 10. Kodea

[`kodea/`](kodea/) karpetan zerbitzaritik kopiatutako konfigurazio-fitxategiak:

| Fitxategia | Zerbitzarian | Atala |
|---|---|---|
| [`dmz-000-default.conf`](kodea/dmz-000-default.conf) | `/etc/apache2/sites-available/000-default.conf` | [3.2](#32-ostalari-birtualak) |
| [`dmz-default-ssl.conf`](kodea/dmz-default-ssl.conf) | `/etc/apache2/sites-available/default-ssl.conf` | [3.2](#32-ostalari-birtualak) |
| [`named.conf.local`](kodea/named.conf.local) | `/etc/bind/named.conf.local` | [4.1](#41-instalazioa-eta-zonak) |
| [`db.biohealth.local`](kodea/db.biohealth.local) | `/etc/bind/db.biohealth.local` | [4.1](#41-instalazioa-eta-zonak) |
| [`db.192.168.20`](kodea/db.192.168.20) | `/etc/bind/db.192.168.20` | [4.1](#41-instalazioa-eta-zonak) |
| [`sshd_sftp.conf`](kodea/sshd_sftp.conf) | `/etc/ssh/sshd_config` (zatia) | [5.3](#53-openssh-konfigurazioa) |

[⬅ Hasierara itzuli](../README.md)
