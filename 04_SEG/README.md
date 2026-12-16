# 04 · SEG — Segurtasuna (pfSense)

BioHealth-en sarea pfSense suebaki batek (BioHealthFW) babesten du: sareak bereizten ditu eta haien arteko trafiko guztia iragazten du. Suebaki horren gainean Suricata IDSa eta bi OpenVPN VPN dabiltza, eta DMZan OpenCanary honeypot bat dago, erasoak erakarri eta erregistratzen dituena. Atal honek konfigurazio bakoitza, haren justifikazioa eta egindako probak jasotzen ditu, pantaila-argazkiak ebidentzia gisa erabiliz.

## Aurkibidea

1. [Sarrera eta helburuak](#1-sarrera-eta-helburuak)
   - [1.1 Segurtasun-arkitektura](#11-segurtasun-arkitektura)
   - [1.2 Arauetan erabilitako helbideak](#12-arauetan-erabilitako-helbideak)
2. [Egindako lana](#2-egindako-lana)
   - [2.1 Suebakia (SEG RA4)](#21-suebakia-seg-ra4)
   - [2.2 VPNak OpenVPN-ekin (SEG RA3)](#22-vpnak-openvpn-ekin-seg-ra3)
   - [2.3 IDSa Suricatarekin (SEG RA2)](#23-idsa-suricatarekin-seg-ra2)
   - [2.4 Honeypota OpenCanaryrekin (SEG RA2)](#24-honeypota-opencanaryrekin-seg-ra2)
   - [2.5 HTTPS pfSense-ren administrazioan (SEG RA1)](#25-https-pfsense-ren-administrazioan-seg-ra1)
3. [Egiaztapenak eta probak](#3-egiaztapenak-eta-probak)
   - [3.1 VPNak](#31-vpnak)
   - [3.2 Honeypota: SSH bidezko sarbide-saiakerak](#32-honeypota-ssh-bidezko-sarbide-saiakerak)
   - [3.3 Nmap eskaneatzea: Suricataren alertak](#33-nmap-eskaneatzea-suricataren-alertak)
   - [3.4 HTTPS](#34-https)
4. [Ondorioak eta hobekuntzak](#4-ondorioak-eta-hobekuntzak)

Lotutako dokumentuak: [Kontingentzia-plana](<kontingentzia-plana (1).md>) eta [Datuak babesteko plana](<datuak-babesteko-plana (1).md>).

---

## 1. Sarrera eta helburuak

Atal honen helburua BioHealth-en sarearen perimetroa eta barne-segmentazioa babestea da, ikasgaiaren emaitzen arabera:

| Helburua | Emaitza | Erabilitako tresna |
| --- | --- | --- |
| Sareak segmentatu eta haien arteko trafikoa iragazi, lehenetsitako ukapenarekin | SEG RA4 | pfSense suebakia |
| Telelanerako eta egoitzen arteko konexio seguruak eskaini | SEG RA3 | OpenVPN (urruneko sarbidea eta gunez gune) |
| Erasoak eta eskaneatzeak detektatu eta erregistratu | SEG RA2 | Suricata IDSa eta OpenCanary honeypota |
| Administrazio-zerbitzuak zifratu | SEG RA1 | HTTPS, CA propio batekin (CA-Pfsense) |

### 1.1 Segurtasun-arkitektura

Sareen arteko trafiko guztia pfSense suebakitik pasatzen da. Telelanean dagoen langilea eta urruneko egoitza OpenVPN tuneletatik soilik sartzen dira, eta barneko sare bakoitzak bere arau-multzoa du.

```mermaid
flowchart TB
    TELE["Telelanean dagoen langilea<br/>OpenVPN Connect<br/>192.168.71.234 → 10.10.0.2"]
    WAN["Internet / WAN<br/>Bogon sareak blokeatuta<br/>VPNa eta ICMPa soilik baimenduta"]
    SEDE["Urruneko egoitza<br/>pfSense 192.168.71.25<br/>LAN 192.168.50.0/24"]
    FW["pfSense BioHealthFW · WAN 192.168.71.6<br/>Interfaze bakoitzeko arauak, lehenetsitako ukapenarekin<br/>Suricata IDS · OpenVPN 1194 eta 1195"]
    INFRA["INFRA<br/>192.168.10.0/24<br/>DNS / AD .100<br/>Proba-ekipoa .6"]
    DMZ["DMZ<br/>192.168.20.0/24<br/>Web zerbitzaria .10<br/>Honeypota .150"]
    LAN["LAN<br/>Erabiltzaileen ekipoak<br/>Web 80 eta 443"]
    VPN["OpenVPN tunelak<br/>10.10.0.0/24 urrunekoa<br/>10.8.0.0/30 egoitza"]
    TELE -- "UDP 1194" --> FW
    WAN --> FW
    SEDE -- "UDP 1195" --> FW
    FW --> INFRA
    FW --> DMZ
    FW --> LAN
    FW --> VPN
```

### 1.2 Arauetan erabilitako helbideak

| Ekipoa edo sarea | Helbidea | Funtzioa |
| --- | --- | --- |
| pfSense (BioHealthFW) | 192.168.71.6 (WAN) | Perimetro-suebakia, IDSa eta VPN zerbitzaria |
| INFRA sarea | 192.168.10.0/24 | Azpiegitura-zerbitzariak |
| DNS / AD zerbitzaria | 192.168.10.100 | Barneko DNSa eta direktorioa |
| Proba-ekipoa | 192.168.10.6 | Erasoen simulazioa (Nmap, SSH saiakerak) |
| DMZ sarea | 192.168.20.0/24 | Kanpora irekitako zerbitzuak |
| Web zerbitzaria | 192.168.20.10 | Enpresaren weba, SSH bidez administratua |
| Honeypota (dmzpote) | 192.168.20.150 | OpenCanary (SSH faltsua, FTP, HTTP) eta SSH erreala 2222 atakan |
| Beste egoitzaren sarea | 192.168.50.0/24 | Gunez guneko VPNaren bidez eskuragarri |
| Urruneko sarbideko VPN tunela | 10.10.0.0/24 | OpenVPN bezeroak |
| Gunez guneko VPN tunela | 10.8.0.0/30 | Beste egoitzarekiko lotura (192.168.71.25) |

---

## 2. Egindako lana

### 2.1 Suebakia (SEG RA4)

Suebakiak sarea sei interfazetan banatzen du: WAN, INFRA, DMZ, LAN, LAB eta OpenVPN. Interfaze bakoitzean beharrezko trafikoa soilik baimentzen da, eta azken arauak gainerako guztia blokeatzen du (lehenetsitako ukapen-politika). Arauak goitik behera ebaluatzen dira, eta bat datorren lehenengoa aplikatzen da.

**Zergatik pfSense**

- Kode irekikoa eta doakoa da, eta enpresa baten perimetro-suebakia izateko pentsatuta dago.
- Ekipo berean biltzen ditu iragazketa, NATa, OpenVPN eta Suricata bezalako paketeak, dena web interfaze batetik kudeatuta.
- Sare guztien artean dagoenez, guneen arteko trafikoak ezin ditu arauak saihestu.

#### WAN arauak

Kanpotik, VPN konexioak eta diagnostikorako ICMPa soilik onartzen dira.

| Ekintza | Protokoloa | Jatorria | Helmuga | Ataka | Justifikazioa |
| --- | --- | --- | --- | --- | --- |
| Blokeatu | Edozein | Bogon sareak | Edozein | Edozein | IANAk esleitu gabeko helbideak baztertzen ditu, ordezkapen-erasoetan ohikoak |
| Baimendu | UDP | Edozein | WAN address | 1194 | Urruneko sarbideko OpenVPN zerbitzaria |
| Baimendu | IPv4 | 192.168.71.25 | WAN address | Edozein | Gunez guneko VPNaren urruneko muturra |
| Baimendu | ICMP | Edozein | WAN address | — | Diagnostikoa ping bidez |
| Blokeatu | IPv4 | Edozein | Edozein | Edozein | Lehenetsitako ukapena |
| Baimendu | UDP | Edozein | WAN address | 1194 | OpenVPN morroiak sortutako araua; blokeoaren ondoren dagoenez, ez da inoiz aplikatzen (ikus [hobekuntzak](#42-hobekuntza-proposamenak)) |

![WAN interfazeko arauak](img/WANRULES.png)

#### INFRA arauak

INFRA da administrazio-sarea: zerbitzariek eguneraketak, DNSa eta NTPa behar dituzte, eta hemendik administratzen dira DMZko makinak.

| Ekintza | Protokoloa | Helmuga | Ataka | Justifikazioa |
| --- | --- | --- | --- | --- |
| Baimendu | TCP | INFRA address | 80, 443 | Blokeoaren aurkako araua: pfSense-ren webgunerako sarbidea |
| Baimendu | IPv4 | 192.168.50.0/24 | Edozein | Beste egoitzarako trafikoa VPN bidez |
| Baimendu | UDP | Edozein | 123 (NTP) | Zerbitzarien ordu-sinkronizazioa |
| Baimendu | TCP | LAN subnets | 445 | SMB / AD LANeko ekipoetara |
| Baimendu | TCP | 192.168.20.10 | 22 | Web zerbitzariaren administrazioa SSH bidez |
| Baimendu | TCP | 192.168.20.150 | 2222 | Honeypotaren administrazioa SSH erreal bidez |
| Baimendu | ICMP | Edozein | — | Diagnostikoa |
| Baimendu | TCP | Edozein | 443 | Eguneraketak eta nabigazioa (HTTPS) |
| Baimendu | TCP | Edozein | 80 | Eguneraketak eta nabigazioa (HTTP) |
| Baimendu | TCP/UDP | Edozein | 53 | DNS ebazpena |
| Blokeatu | IPv4 | Edozein | Edozein | Lehenetsitako ukapena |

![INFRA interfazeko arauak](img/infra.png)

#### DMZ arauak

DMZak ezin du barneko sareetarako konexiorik hasi. Horrela, kanpora irekitako zerbitzari bat arriskuan jartzen bada, erasotzaileak ezin du INFRA edo LAN sareetara jauzi egin.

| Ekintza | Protokoloa | Helmuga | Ataka | Justifikazioa |
| --- | --- | --- | --- | --- |
| Baimendu | TCP/UDP | This Firewall | 53 | DNSa pfSense bidez |
| Baimendu | TCP/UDP | 192.168.10.100 | 53 | Barneko DNSa |
| Baimendu | ICMP | INFRA subnets | — | Ping-a monitorizaziorako |
| Blokeatu | IPv4 | 192.168.0.0/16 | Edozein | Barneko edozein saretarako sarbidea eragozten du |
| Baimendu | IPv4 | Edozein | Edozein | Internetera irteera (blokeoaren ondoren doa, beraz kanpoko helmugak soilik hartzen ditu) |

![DMZ interfazeko arauak](img/dmz.png)

#### LAN arauak

Erabiltzaileek nabigatu, domeinu-zerbitzaria erabili eta beste egoitzara iritsi daitezke. Honeypoteko zerbitzuetarako sarbidea ere baimenduta dago, barnetik egindako erasoak ere erregistratzeko.

| Ekintza | Protokoloa | Helmuga | Ataka | Justifikazioa |
| --- | --- | --- | --- | --- |
| Baimendu | IPv4 | 192.168.50.0/24 | Edozein | Beste egoitzarako sarbidea VPN bidez |
| Baimendu | TCP | 192.168.20.150 | 2222 | Honeypotaren SSH erreala |
| Baimendu | TCP | 192.168.20.150 | 22 | Honeypotaren SSH faltsua (OpenCanary) |
| Baimendu | TCP | 192.168.20.150 | 21 | Honeypotaren FTPa |
| Baimendu | TCP | 192.168.20.150 | 80 | Honeypotaren HTTPa |
| Baimendu | TCP | 192.168.20.10 | 22 | Web zerbitzariaren SSHa |
| Baimendu | TCP/UDP | 192.168.10.100 | Edozein | Domeinu-zerbitzariaren zerbitzuak (DNS, AD) |
| Baimendu | TCP/UDP | This Firewall | 53 | DNSa |
| Baimendu | TCP | Edozein | 80 | HTTP nabigazioa |
| Baimendu | TCP | Edozein | 443 | HTTPS nabigazioa |
| Blokeatu | IPv4 | Edozein | Edozein | Lehenetsitako ukapena |

![LAN interfazeko arauak](img/LANFW1RULES.png)

#### Irteerako NATa

Irteerako NATa modu automatikoan dago. Barneko sareak (192.168.10.0/24, 192.168.20.0/24, 192.168.30.0/24 eta 192.168.40.254/32) eta VPN tunelen sareak (10.8.0.0/30 eta 10.10.0.0/24) barne hartzen ditu, beraz guztiak suebakiaren WAN helbidearekin ateratzen dira Internetera. ISAKMP araua (500 ataka) jatorrizko atakarekin mantentzen da, IPsec-ekin bateragarria izateko.

![Irteerako NAT automatikoa](img/tunel.png)

### 2.2 VPNak OpenVPN-ekin (SEG RA3)

Bi VPN muntatu dira OpenVPN erabiliz pfSense-n bertan: bata langileen urruneko sarbiderako, eta bestea gunez gunekoa, bi egoitzak lotzeko.

**Softwarearen aukeraketa eta kokapena**

- **OpenVPN** pfSense-n integratuta dator, TLS eta ziurtagiriak erabiltzen ditu, kode irekikoa da, eta bezero ofiziala du (OpenVPN Connect) Windows, macOS, Linux eta mugikorretarako.
- **Perimetroko suebakian**: tunela trafikoa iragazten duen ekipo berean amaitzen da, beraz VPNaren trafikoa OpenVPN interfazeko arauetatik pasatzen da, beste edozein sareren trafikoa bezala. Ez da barneko zerbitzarietarako atakarik ireki behar.
- **UDP**, TCPk baino gainkarga txikiagoa duelako eta TCP barruko TCParen arazoa saihesten duelako.

**Konfiguratutako zerbitzariak**

| VPNa | Ataka | Tunelaren sarea | Urruneko muturra | Zifratzea |
| --- | --- | --- | --- | --- |
| Urruneko sarbidea (ovpns2) | UDP 1194 | 10.10.0.0/24 | VPN-bezero erabiltzailea (192.168.71.234), IP birtuala 10.10.0.2 | AES-256-GCM |
| Gunez gune (ovpns1, VPN-SERVER) | UDP 1195 | 10.8.0.0/30 | 192.168.71.25, IP birtuala 10.8.0.1 | AES-256-GCM, AES-128-GCM, CHACHA20-POLY1305, AES-256-CBC; laburpena SHA256 |

Gunez guneko moduan, beste egoitzako pfSense-k bezero gisa jarduten du (vpnclient, Peer to Peer SSL/TLS modua) 192.168.71.6:1195 helbidearen aurka. Urruneko 192.168.50.0/24 sarea INFRA eta LAN sareetatik eskuragarri dago, suebakiaren arauei esker.

![Gunez guneko bezeroaren konfigurazioa, beste egoitzako pfSense-n](img/vpnclientside.png)

**Aplikatutako segurtasuna**

- Ziurtagiri bidezko autentifikazioa (SSL/TLS modua), ez pasahitz partekatu bidezkoa. Ziurtagiriak CA-Pfsense-k ematen ditu (ikus [2.5 atala](#25-https-pfsense-ren-administrazioan-seg-ra1)).
- AES-256-GCM zifratzea negoziatuta urruneko sarbideko tunelean.
- WANean UDP 1194 ataka soilik irekitzen da edonorentzat, eta 192.168.71.25 helbidearen trafikoa, baimendutako gunez guneko mutur bakarra.
- Irteerako NAT automatikoak tunelen sareak barne hartzen ditu, beraz VPN bezeroak ere Internetera atera daitezke suebakiaren bidez.

### 2.3 IDSa Suricatarekin (SEG RA2)

Suricata pfSense-ren pakete gisa instalatuta dago, eta sinadura publikoen bidezko eskaneatzeak zein honeypoterako sarbideak detektatzen ditu, azken hauek arau propio baten bidez.

**Softwarearen aukeraketa eta kokapena**

- **Suricata** kode irekiko IDS/IPS bat da, hari anitzekoa, Snort-en sinadurekin eta Emerging Threats (ET Open) multzoarekin bateragarria. pfSense-ren webgunetik instalatu eta kudeatzen da.
- **Suebakian**: sareen arteko trafiko guztia pfSense-tik pasatzen denez, Suricatak DMZan sartzen eta irteten dena ikusten du, ekipo gehigarririk edo ispilu-atakarik behar gabe.
- **IDS modua (alerta)**: gertaerak blokeatu gabe erregistratzen dira, positibo faltsuengatik trafiko legitimoa ez mozteko arauak doitzen diren bitartean.

**Arau aktiboak**

| SID | Jatorria | Klasea | Zer detektatzen du |
| --- | --- | --- | --- |
| 1:9000002 | Arau propioa | Not Assigned | "Acceso HTTP al honeypot DMZ": honeypotaren 80 atakarako edozein TCP konexio |
| 1:2024364 | ET Open | Web Application Attack (1. lehentasuna) | "ET SCAN Possible Nmap User-Agent Observed": Nmap bidezko web eskaneatzea |
| 1:2200025 | Suricataren deskodetzaile-arauak | Generic Protocol Command Decode | "SURICATA ICMPv4 unknown code": ICMP pakete anomaloak |

### 2.4 Honeypota OpenCanaryrekin (SEG RA2)

Honeypota DMZko Debian makina bat da (dmzpote), OpenCanary duena: zerbitzu zaurgarriak imitatzen ditu eta sarbide-saiakera bakoitza `/var/tmp/opencanary.log` fitxategian erregistratzen du.

**Softwarearen aukeraketa eta kokapena**

- **OpenCanary** Python-en idatzitako interakzio baxuko honeypot bat da: zerbitzuak simulatzen ditu benetakoak exekutatu gabe, beraz erasotzaileak kontrola hartzeko arriskua txikia da. JSON erregistroak sortzen ditu, berrikusteko edo SIEM batera bidaltzeko errazak.
- **DMZan**: erasotzaile batek lehenik bertan bilatuko luke, eta DMZko arauek INFRA edo LAN sareetara jauzi egitea eragozten diote, honeypota arriskuan jartzea lortzen badu ere.
- **SSH erreala 2222 atakara eramanda**: 22 ataka libre geratzen da SSH faltsuarentzat. INFRA eta LAN sareak soilik irits daitezke 2222 atakara, makina administratzeko.

**Simulatutako zerbitzuak**

| Ataka | Zerbitzua | Nola aurkezten da |
| --- | --- | --- |
| 22 | SSH faltsua | SSH-2.0-OpenSSH_5.1p1 Debian-4 bertsioa iragartzen du, zaharra eta, beraz, erakargarria |
| 21 | FTP faltsua | Saioa hasteko FTP zerbitzaria |
| 80 | HTTP faltsua | Synology DiskStation NAS baten saio-hasierako orria, beti "The account or password is invalid" erantzuten duena |
| 2222 | SSH erreala | Honeypotaren administrazioa (ez da amua) |

![Honeypotaren HTTP orri faltsua, Synology NAS bat imitatzen duena](img/honeypag.png)

### 2.5 HTTPS pfSense-ren administrazioan (SEG RA1)

Web zerbitzu guztiek eta VPNek CA propio batek sinatutako ziurtagiriak erabiltzen dituzte: CA-Pfsense, pfSense-n sortua. Ez dira ziurtagiri autosinatu solteak: erro-CA bakarra dago, eta hortik abiatuta zerbitzari bakoitzak bere ziurtagiria du. Nahikoa da CA enpresako ekipoetan inportatzea, nabigatzaileak ziurtagiri guztietan konfiantza izan dezan.

- **Zergatik HTTPS**: administratzailearen kredentzialak eta suebakiaren konfigurazioa TLS bidez zifratuta bidaiatzen dute. Sarean inork ezin ditu irakurri edo aldatu.
- **Konfigurazioa**: ziurtagiriak System > Cert Manager atalean kudeatzen dira. Webgunearena System > Advanced > Admin Access atalean esleitzen da, HTTPS protokoloarekin.

**Ziurtagiri-emailea (CA)**

| CA | Mota | Baliozkotasuna | Emandako ziurtagiriak |
| --- | --- | --- | --- |
| CA-Pfsense (CN=CA-pfsense) | Barnekoa, erroa (self-signed) | 2026/11/26tik 2036/11/23ra | 7 |

<!-- Argazkia igotzeko falta da: ![CA-Pfsense System > Cert Manager > CAs atalean](img/ca-pfsense.png) -->

**CA-Pfsense-k emandako ziurtagiriak**

| Ziurtagiria | Mota | CN | Erabilera |
| --- | --- | --- | --- |
| Cert-Pfsense | Zerbitzaria | pfsense.local | pfSense-ren administrazio-webgunea (webConfigurator) |
| CA-DMZ | Zerbitzaria | 192.168.20.10 | DMZko web zerbitzariaren HTTPSa |
| CA-intranet | Zerbitzaria | intfranet.biohealth.local | Intranetaren HTTPSa |
| Cert-VPNServer | Zerbitzaria | Cert-VPNServer | Gunez guneko OpenVPN zerbitzaria |
| Cert-VPNClient | Erabiltzailea | Cert-VPNClient | Gunez guneko OpenVPN bezeroa |
| CA-AccesoRemoto | Zerbitzaria | CA-AccesoRemoto | Urruneko sarbideko OpenVPN zerbitzaria |
| cert-vpnuser | Erabiltzailea | VPN-bezero | Urruneko sarbideko VPNaren erabiltzailea |

Ziurtagiri guztiak 10 urtez dira baliozkoak, eman zirenetik (2026ko azaroa eta abendua artean).

<!-- Argazkia igotzeko falta da: ![CA-Pfsense-k emandako ziurtagiriak](img/certificados.png) -->

---

## 3. Egiaztapenak eta probak

Proba guztiak 2026ko abenduan egin ziren. Erasoak INFRA sareko proba-ekipotik (192.168.10.6) simulatu ziren.

> ⚠️ Honeypotaren eta Suricataren probak (abenduaren 1a) honeypotak oraindik 192.168.20.10 IPa zuenean egin ziren. Gaur egun honeypota 192.168.20.150 helbidean dago, eta .10 enpresaren web zerbitzaria da. Horregatik agertzen da .10 helbidea argazki horietan.

### 3.1 VPNak

**Gunez guneko tunela (abenduaren 14a).** Lehen saiakeran (8:11), beste egoitzako bezeroak "Waiting for response from peer" erakusten zuen eta ez zen trafikorik trukatzen. Konfigurazioa doitu ondoren, tunela 9:51n ezarri zen.

![Gunez guneko tunelaren lehen saiakera: Waiting for response from peer](img/bezstats.png)

**Urruneko sarbidea.** OpenVPN Connect bezeroa 192.168.71.6 helbidera (BioHealthFW) konektatzen da eta "Securely Connected!" erakusten du.

![OpenVPN Connect bezeroa konektatuta](img/vpnvliente.png)

**Zerbitzarien egoera.** Status > OpenVPN atalean bi tunelak ikusten dira:

- **ovpns2 (UDP 1194)**: VPN-bezero bezeroa konektatuta, 192.168.71.234 jatorriarekin, 10.10.0.2 IP birtualarekin eta AES-256-GCM zifratzearekin.
- **ovpns1 (UDP 1195)**: gunez guneko tunela *Connected (Success)* egoeran, 192.168.71.25 muturrarekin eta trafikoa bi noranzkoetan.

![OpenVPN zerbitzarien egoera: bi tunelak konektatuta](img/vpn%20status.png)

**Emaitza**: ✅ bi VPNak ezarrita eta zifratuta daude.

### 3.2 Honeypota: SSH bidezko sarbide-saiakerak

2026ko abenduaren 1ean, 12:20 inguruan, proba-ekipotik (192.168.10.6) honeypoteko SSH faltsuan sartzen saiatu ziren `admin` erabiltzailearekin. OpenCanary-k honako hau erregistratu zuen:

| Ordua | logtype | Gertaera | Xehetasuna |
| --- | --- | --- | --- |
| 12:20:37 | 4002 | Saio-hasiera saiakera | `admin` erabiltzailea, 42016 jatorri-ataka. Pasahitzean teklatuaren ihes-sekuentzia bat ere jaso zen: OpenCanary-k idatzitako guztia gordetzen du |
| 12:20:42 | 4000 | Saio berria | 1. saioa, 45930 jatorri-ataka |
| 12:20:42 | 4001 | Bertsio-trukea | Erasotzailearen bezeroa: SSH-2.0-OpenSSH_10.0p2 Debian-8 |
| 12:20:44 | 4002 | Saio-hasiera saiakera | `admin` erabiltzailea, pasahitza testu argian |
| 12:20:52 | 4002 | Saio-hasiera saiakera | `admin` erabiltzailea, beste pasahitz bat testu argian |

Erregistro bakoitzak jatorriko IPa eta ataka, helmuga, data eta probatutako kredentzialak jasotzen ditu, erasotzailea identifikatzeko eta haren teknikak aztertzeko nahikoa informazioa.

![OpenCanary-ren erregistroa, SSH bidezko sarbide-saiakerekin](img/canylog.png)

**Emaitza**: ✅ saiakera guztiak erregistratu ziren, eta erasotzaileak ez zuen inoiz benetako shell-ik lortu.

### 3.3 Nmap eskaneatzea: Suricataren alertak

Egun berean, Nmap eskaneatze bat egin zen proba-ekipotik honeypotaren aurka. Suricatak honako alerta hauek sortu zituen:

- **12:59:11** — *SURICATA ICMPv4 unknown code* (1:2200025): Nmap-en zundek eragindako ICMP pakete anomaloa, 192.168.20.10 eta 192.168.10.6 artean.

![SURICATA ICMPv4 unknown code alerta](img/surialert2.png)

- **13:10:09** — arau propioaren lau alerta (1:9000002, *Acceso HTTP al honeypot DMZ*), 38134 eta 38146 jatorri-atakak 80 atakara, eta 1. lehentasuneko *ET SCAN Possible Nmap User-Agent Observed* alerta bat (1:2024364), Nmap-en User-Agent-a identifikatzen duena.

![Arau propioaren eta ET SCAN Nmap-en alertak](img/suricatalert.png)

**Emaitza**: ✅ erasoa bi sistema independentek erregistratu zuten: OpenCanary-k honeypotaren barnetik eta Suricatak sarearen mailan. Batak huts egiten badu ere, besteak gertaeraren arrastoa gordetzen du.

### 3.4 HTTPS

pfSense-ren administrazio-webgunea HTTPS bidez zerbitzatzen da, `https://pfsense.local` helbidean. Nabigatzaileak giltzarrapoa erakusten du inolako abisurik gabe: ziurtagiria CA-Pfsense-k sinatzen du, ekipoan inportatuta dagoena, eta izena ziurtagiriaren CNarekin bat dator.

<!-- Argazkia igotzeko falta da: ![pfSense-ren webgunerako HTTPS sarbidea, giltzarrapoarekin](img/https.png) -->

**Emaitza**: ✅ administrazio-saioa zifratuta dago eta ez du ziurtagiri-abisurik ematen.

---

## 4. Ondorioak eta hobekuntzak

### 4.1 Ondorioak

- Sarea segmentatuta dago, eta interfaze bakoitzak lehenetsitako ukapena du: beharrezkoa ez den trafikoa blokeatzen da.
- DMZ isolatuta dago: bertako zerbitzari bat arriskuan jarriz gero, erasotzaileak ezin du barneko sareetara jauzi egin.
- Langileek eta beste egoitzak OpenVPN bidez sartzen dira, ziurtagiriekin eta AES-256-GCM zifratzearekin.
- Erasoak bi geruzatan detektatzen dira: Suricata sarean eta OpenCanary honeypotean. Probetan, Nmap eskaneatzea eta SSH saiakerak biak erregistratu ziren.
- Administrazioa HTTPS bidez egiten da, CA propio batek sinatutako ziurtagiriekin.

### 4.2 Hobekuntza-proposamenak

| Arloa | Hobekuntza | Zergatik |
| --- | --- | --- |
| DMZ arauak | 192.168.0.0/16 blokeoa RFC1918 sare guztiak biltzen dituen alias batekin ordeztu (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16) | Gaur egungo arauak ez ditu VPN tunelen sareak (10.8.0.0/30, 10.10.0.0/24) estaltzen, eta azken "edozein" arauak DMZtik VPN bezeroetara iristea ahalbidetzen du |
| WAN arauak | Blokeoaren ondoren dagoen "OpenVPN wizard" araua ezabatu | Bikoiztua da eta ez da inoiz aplikatzen; arauen irakurketa nahasten du |
| WAN arauak | ICMPa echo-request motara mugatu, edo IP jakinetara | Edonork egin dezake ping WANari, eta horrek suebakia ikusgai uzten du eskaneatzeetan |
| Gunez guneko VPNa | AES-256-CBC zifratzeen zerrendatik kendu | GCM eta CHACHA20-POLY1305 autentifikatutako zifratzeak dira; CBC zaharragoa eta ahulagoa da |
| Suricata | Arauak doitu ondoren, IPS (inline) moduan jarri; ET Open arauen eguneraketa automatikoa aktibatu | Gaur egun alertak sortzen ditu baina ez ditu erasoak blokeatzen |
| Honeypota | Erregistroak syslog edo SIEM batera bidali, eta posta bidezko alertak konfiguratu | Erasoa denbora errealean jakin ahal izateko, makinan sartu gabe |
| Honeypota | 2222 ataka SSH erreala gako bidezko autentifikaziora mugatu | Administrazio-sarbidea pasahitzen aurkako indar gordineko erasoetatik babesteko |

### 4.3 Berresteko puntuak

- Zein interfazetan entzuten duen Suricatak (DMZ, WAN edo hainbat).
- LAN eta LAB sareen helbide-tartea, eta LAB eta OpenVPN interfazeetako arauak dokumentatu.
- LANeko arauek oraindik ez dute trafikorik erregistratu (0/0 B); LANeko ekipo batetik probatu behar dira.
- Intranetaren ziurtagiriak `intfranet.biohealth.local` CNa du. Intranetak `intranet.biohealth.local` helbidean erantzuten badu, nabigatzaileak izen-errorea emango du eta ziurtagiria berriro eman beharko da.
- HTTPS ataleko argazkiak (`ca-pfsense.png`, `certificados.png`, `https.png`) `img/` karpetara igo eta README-n aktibatu.

[⬅ Hasierara itzuli](../)
