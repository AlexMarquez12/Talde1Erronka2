# Segurtasun-dokumentazioa: pfSense (Erronka 2)

BioHealth-en sarea pfSense suebaki batek babesten du: sareak bereizten ditu eta haien arteko trafiko guztia iragazten du. Suebaki horren gainean Suricata IDSa eta bi OpenVPN VPN dabiltza, eta DMZan OpenCanary honeypot bat dago, erasoak erakarri eta erregistratzen dituena. Dokumentu honek atal bakoitzaren konfigurazioa eta probak jasotzen ditu, pantaila-argazkiak ebidentzia gisa erabiliz.

## Aurkibidea

1. [Segurtasun-arkitektura](#segurtasun-arkitektura)
2. [Suebakia (SEG RA4)](#suebakia-seg-ra4)
3. [Urruneko sarbiderako VPNa (SEG RA3)](#urruneko-sarbiderako-vpna-seg-ra3)
4. [IDSa Suricatarekin (SEG RA2)](#idsa-suricatarekin-seg-ra2)
5. [Honeypota OpenCanaryrekin (SEG RA2)](#honeypota-opencanaryrekin-seg-ra2)
6. [HTTPS pfSense-ren administrazioan (SEG RA1)](#https-pfsense-ren-administrazioan-seg-ra1)
7. [Berresteko puntuak](#berresteko-puntuak)

Lotutako dokumentuak: [Kontingentzia-plana](kontingentzia-plana.md) eta [Datuak babesteko plana](datuak-babesteko-plana.md).

## Segurtasun-arkitektura

Sareen arteko trafiko guztia pfSense suebakitik pasatzen da.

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

Telelanean dagoen langilea eta urruneko egoitza OpenVPN tuneletatik soilik sartzen dira. Suebakitik, barneko sare bakoitzak bere arauak ditu.

## Suebakia (SEG RA4)

Suebakia pfSense bat da (BioHealthFW, WAN 192.168.71.6), eta sarea sei interfazetan banatzen du: WAN, INFRA, DMZ, LAN, LAB eta OpenVPN. Interfaze bakoitzean beharrezko trafikoa soilik baimentzen da, eta azken arauak gainerako guztia blokeatzen du (lehenetsitako ukapen-politika). Arauak goitik behera ebaluatzen dira, eta bat datorren lehenengoa aplikatzen da.

### Zergatik pfSense

- Kode irekikoa eta doakoa da, eta enpresa baten perimetro-suebakia izateko pentsatuta dago.
- Ekipo berean biltzen ditu iragazketa, NATa, OpenVPN eta Suricata bezalako paketeak, dena web interfaze batetik kudeatuta.
- Sare guztien artean dagoenez, guneen arteko trafikoak ezin ditu arauak saihestu.

### Arauetan erabilitako helbideak

| Ekipoa edo sarea | Helbidea | Funtzioa |
| --- | --- | --- |
| INFRA sarea | 192.168.10.0/24 | Azpiegitura-zerbitzariak |
| DNS / AD zerbitzaria | 192.168.10.100 | Barneko DNSa eta direktorioa |
| DMZ sarea | 192.168.20.0/24 | Kanpora irekitako zerbitzuak |
| Web zerbitzaria | 192.168.20.10 | Enpresaren weba, SSH bidez administratua |
| Honeypota | 192.168.20.150 | OpenCanary (SSH faltsua, FTP, HTTP) eta SSH erreala 2222 atakan |
| Beste egoitzaren sarea | 192.168.50.0/24 | Gunez guneko VPNaren bidez eskuragarri |
| Urruneko sarbideko VPN tunela | 10.10.0.0/24 | OpenVPN bezeroak |
| Gunez guneko VPN tunela | 10.8.0.0/30 | Beste egoitzarekiko lotura (192.168.71.25) |

### WAN arauak

| Ekintza | Protokoloa | Jatorria | Helmuga | Ataka | Justifikazioa |
| --- | --- | --- | --- | --- | --- |
| Blokeatu | Edozein | Bogon sareak | Edozein | Edozein | IANAk esleitu gabeko helbideak baztertzen ditu, ordezkapen-erasoetan ohikoak |
| Baimendu | UDP | Edozein | WAN address | 1194 | Urruneko sarbideko OpenVPN zerbitzaria (morroiak sortua) |
| Baimendu | IPv4 | 192.168.71.25 | WAN address | Edozein | Gunez guneko VPNaren urruneko muturra |
| Baimendu | ICMP | Edozein | WAN address | — | Diagnostikoa ping bidez |
| Blokeatu | IPv4 | Edozein | Edozein | Edozein | Lehenetsitako ukapena |

![WAN interfazeko arauak](img/WANRULES.png)

### INFRA arauak

| Ekintza | Protokoloa | Helmuga | Ataka | Justifikazioa |
| --- | --- | --- | --- | --- |
| Baimendu | TCP | INFRA address | 80, 443 | Blokeoaren aurkako araua: pfSense-ren webgunerako sarbidea |
| Baimendu | IPv4 | 192.168.50.0/24 | Edozein | Beste egoitzarako trafikoa VPN bidez |
| Baimendu | UDP | Edozein | 123 (NTP) | Zerbitzarien ordu-sinkronizazioa |
| Baimendu | TCP | LAN subnets | 445 | SMB / AD LANeko ekipoetara |
| Baimendu | TCP | 192.168.20.10 | 22 | Web zerbitzariaren administrazioa SSH bidez |
| Baimendu | TCP | 192.168.20.150 | 2222 | Honeypotaren administrazioa SSH erreal bidez |
| Baimendu | ICMP | Edozein | — | Diagnostikoa |
| Baimendu | TCP | Edozein | 80, 443 | Eguneraketak eta nabigazioa |
| Baimendu | TCP/UDP | Edozein | 53 | DNS ebazpena |
| Blokeatu | IPv4 | Edozein | Edozein | Lehenetsitako ukapena |

![INFRA interfazeko arauak](img/infra.png)

### DMZ arauak

DMZak ezin du barneko sareetarako konexiorik hasi. Horrela, kanpora irekitako zerbitzari bat arriskuan jartzen bada, erasotzaileak ezin du INFRA edo LAN sareetara jauzi egin.

| Ekintza | Protokoloa | Helmuga | Ataka | Justifikazioa |
| --- | --- | --- | --- | --- |
| Baimendu | TCP/UDP | This Firewall | 53 | DNSa pfSense bidez |
| Baimendu | TCP/UDP | 192.168.10.100 | 53 | Barneko DNSa |
| Baimendu | ICMP | INFRA subnets | — | Ping-a monitorizaziorako |
| Blokeatu | IPv4 | 192.168.0.0/16 | Edozein | Barneko edozein saretarako sarbidea eragozten du |
| Baimendu | IPv4 | Edozein | Edozein | Internetera irteera (blokeoaren ondoren doa, beraz kanpoko helmugak soilik hartzen ditu) |

![DMZ interfazeko arauak](img/dmz.png)

### LAN arauak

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

### Irteerako NATa

Irteerako NATa modu automatikoan dago. Barneko sareak (192.168.10.0/24, 192.168.20.0/24, 192.168.30.0/24 eta 192.168.40.254/32) eta VPN tunelen sareak (10.8.0.0/30 eta 10.10.0.0/24) barne hartzen ditu, beraz guztiak suebakiaren WAN helbidearekin ateratzen dira Internetera.

![Irteerako NAT automatikoa](img/tunel.png)

## Urruneko sarbiderako VPNa (SEG RA3)

Bi VPN muntatu dira OpenVPN erabiliz pfSense-n bertan, eta biek funtzionatzen dute: bata langileen urruneko sarbiderako, eta bestea gunez gunekoa, bi egoitzak lotzeko.

### Softwarearen aukeraketa eta kokapena

- **OpenVPN** pfSense-n integratuta dator, TLS eta ziurtagiriak erabiltzen ditu, kode irekikoa da, eta bezero ofiziala du (OpenVPN Connect) Windows, macOS, Linux eta mugikorretarako.
- **Perimetroko suebakian**: tunela trafikoa iragazten duen ekipo berean amaitzen da, beraz VPNaren trafikoa OpenVPN interfazeko arauetatik pasatzen da, beste edozein sareren trafikoa bezala. Ez da barneko zerbitzarietarako atakarik ireki behar.
- **UDP**, TCPk baino gainkarga txikiagoa duelako eta TCP barruko TCParen arazoa saihesten duelako.

### Konfiguratutako zerbitzariak

| VPNa | Ataka | Tunelaren sarea | Urruneko muturra | Zifratzea | Egoera |
| --- | --- | --- | --- | --- | --- |
| Urruneko sarbidea (ovpns2) | UDP 1194 | 10.10.0.0/24 | VPN-bezero bezeroa (192.168.71.234), IP birtuala 10.10.0.2 | AES-256-GCM | Bezero 1 konektatuta |
| Gunez gune (ovpns1, VPN-SERVER) | UDP 1195 | 10.8.0.0/30 | 192.168.71.25, IP birtuala 10.8.0.1 | AES-256-GCM, AES-128-GCM, CHACHA20-POLY1305, AES-256-CBC; laburpena SHA256 | Connected (Success) |

Gunez guneko moduan, beste egoitzako pfSense-k bezero gisa jarduten du (vpnclient, Peer to Peer SSL/TLS modua) 192.168.71.6:1195 helbidearen aurka. Urruneko 192.168.50.0/24 sarea INFRA eta LAN sareetatik eskuragarri dago, suebakiaren arauei esker.

### Aplikatutako segurtasuna

- Ziurtagiri bidezko autentifikazioa (SSL/TLS modua), ez pasahitz partekatu bidezkoa.
- AES-256-GCM zifratzea negoziatuta urruneko sarbideko tunelean.
- WANean UDP 1194 ataka soilik irekitzen da edonorentzat, eta 192.168.71.25 helbidearen trafikoa, baimendutako gunez guneko mutur bakarra.
- Irteerako NAT automatikoak tunelen sareak barne hartzen ditu, beraz VPN bezeroak ere Internetera atera daitezke suebakiaren bidez.

### Probak

1. OpenVPN Connect bezeroa 192.168.71.6 helbidera konektatzen da (BioHealthFW) eta "Securely Connected!" erakusten du.
2. Status > OpenVPN atalean VPN-bezero bezeroa agertzen da, 10.10.0.2 IP birtualarekin eta bidalitako eta jasotako trafikoarekin.
3. Gunez guneko tunela Connected (Success) gisa agertzen da. Bezeroaren lehen argazkiak (8:11) "Waiting for response from peer" erakusten zuen; tunela konfigurazioa doitu ondoren ezarri zen (9:51).

![OpenVPN Connect bezeroa konektatuta](img/vpnvliente.png)

![OpenVPN zerbitzarien egoera](img/vpnstatus.png)

![Gunez guneko bezeroaren konfigurazioa](img/vpnclientside.png)

![Gunez guneko tunelaren lehen saiakera](img/bezstats.png)

## IDSa Suricatarekin (SEG RA2)

Suricata pfSense-ren pakete gisa instalatuta dago, eta sinadura publikoen bidezko eskaneatzeak zein honeypoterako sarbideak detektatzen ditu, azken hauek arau propio baten bidez.

### Softwarearen aukeraketa eta kokapena

- **Suricata** kode irekiko IDS/IPS bat da, hari anitzekoa, Snort-en sinadurekin eta Emerging Threats (ET Open) multzoarekin bateragarria. pfSense-ren webgunetik instalatu eta kudeatzen da.
- **Suebakian**: sareen arteko trafiko guztia pfSense-tik pasatzen denez, Suricatak DMZan sartzen eta irteten dena ikusten du, ekipo gehigarririk edo ispilu-atakarik behar gabe.
- **IDS modua (alerta)**: gertaerak blokeatu gabe erregistratzen dira, positibo faltsuengatik trafiko legitimoa ez mozteko arauak doitzen diren bitartean.

### Arau aktiboak

| SID | Jatorria | Klasea | Zer detektatzen du |
| --- | --- | --- | --- |
| 1:9000002 | Arau propioa | Not Assigned | "Acceso HTTP al honeypot DMZ": honeypotaren 80 atakarako edozein TCP konexio |
| 1:2024364 | ET Open | Web Application Attack (1. lehentasuna) | "ET SCAN Possible Nmap User-Agent Observed": Nmap bidezko web eskaneatzea |
| 1:2200025 | Suricataren deskodetzaile-arauak | Generic Protocol Command Decode | "SURICATA ICMPv4 unknown code": ICMP pakete anomaloak |

### Proba

2026ko abenduaren 1ean, Nmap eskaneatze bat egin zen 192.168.10.6 helbidetik (INFRA sarea) DMZko honeypotaren aurka. Suricatak honako hau sortu zuen:

- 12:59:11n, ICMPv4 unknown code alerta bat 192.168.20.10 eta 192.168.10.6 artean, Nmap-en zundek eragina.
- 13:10:09an, 9000002 arau propioaren lau alerta (38134 eta 38146 jatorri-atakak 80 atakara) eta 1. lehentasuneko ET SCAN alerta bat, Nmap-en User-Agent-a identifikatzen duena.

> Proba hauek honeypotak oraindik 192.168.20.10 IPa zuenean egin ziren. Orain honeypota 192.168.20.150 helbidean dago, eta .10 enpresaren web zerbitzaria da.

![Arau propioaren eta ET SCAN Nmap-en alertak](img/suricatalert.png)

![SURICATA ICMPv4 unknown code alerta](img/surialert2.png)

## Honeypota OpenCanaryrekin (SEG RA2)

Honeypota DMZko Debian makina bat da (dmzpote), OpenCanary duena: zerbitzu zaurgarriak imitatzen ditu eta sarbide-saiakera bakoitza erregistratzen du.

### Softwarearen aukeraketa eta kokapena

- **OpenCanary** Python-en idatzitako interakzio baxuko honeypot bat da: zerbitzuak simulatzen ditu benetakoak exekutatu gabe, beraz erasotzaileak kontrola hartzeko arriskua txikia da. JSON erregistroak sortzen ditu, berrikusteko edo SIEM batera bidaltzeko errazak.
- **DMZan**: erasotzaile batek lehenik bertan bilatuko luke, eta DMZko arauek INFRA edo LAN sareetara jauzi egitea eragozten diote, honeypota arriskuan jartzea lortzen badu ere.
- **SSH erreala 2222 atakara eramanda**: 22 ataka libre geratzen da SSH faltsuarentzat. INFRA eta LAN sareak soilik irits daitezke 2222 atakara, makina administratzeko.

### Simulatutako zerbitzuak

| Ataka | Zerbitzua | Nola aurkezten da |
| --- | --- | --- |
| 22 | SSH faltsua | SSH-2.0-OpenSSH_5.1p1 Debian-4 bertsioa iragartzen du, zaharra eta, beraz, erakargarria |
| 21 | FTP faltsua | Saioa hasteko FTP zerbitzaria |
| 80 | HTTP faltsua | Synology DiskStation NAS baten saio-hasierako orria, beti "The account or password is invalid" erantzuten duena |
| 2222 | SSH erreala | Honeypotaren administrazioa (ez da amua) |

### Proba

2026ko abenduaren 1ean, 192.168.10.6 helbidetik, SSH bidez honeypotean sartzen saiatu ziren. `/var/tmp/opencanary.log` fitxategiak honako hau erregistratu zuen:

- Erasotzailearen bezeroaren bertsioa (SSH-2.0-OpenSSH_10.0p2 Debian-8) eta haren jatorriko IPa eta ataka.
- Saioa hasteko saiakera bakoitza (logtype 4002), erabiltzailearekin (`admin`) eta probatutako pasahitzarekin testu argian.
- Saioaren irekiera (logtype 4000) eta bertsio-trukea (logtype 4001).

Proba-saio berean, Suricatak honeypoterako HTTP sarbidearen berri eman zuen (aurreko atala). Horrela, erasoa bi sistema independentek erregistratzen dute.

> Proba hauek honeypotak oraindik 192.168.20.10 IPa zuenean egin ziren. Orain honeypota 192.168.20.150 helbidean dago, eta .10 enpresaren web zerbitzaria da.

![OpenCanary-ren erregistroa, SSH bidezko sarbide-saiakerekin](img/canylog.png)

![Honeypotaren HTTP orri faltsua, Synology NAS bat imitatzen duena](img/honeypag.png)

## HTTPS pfSense-ren administrazioan (SEG RA1)

Web zerbitzu guztiek eta VPNek CA propio batek sinatutako ziurtagiriak erabiltzen dituzte: CA-Pfsense, pfSense-n sortua. Ez dira ziurtagiri autosinatu solteak: erro-CA bakarra dago, eta hortik abiatuta zerbitzari bakoitzak bere ziurtagiria du. Nahikoa da CA enpresako ekipoetan inportatzea, nabigatzaileak ziurtagiri guztietan konfiantza izan dezan.

### Ziurtagiri-emailea (CA)

| CA | Mota | Baliozkotasuna | Emandako ziurtagiriak |
| --- | --- | --- | --- |
| CA-Pfsense (CN=CA-pfsense) | Barnekoa, erroa (self-signed) | 2026/11/26tik 2036/11/23ra | 7 |

![CA-Pfsense System > Cert Manager > CAs atalean](img/ca-pfsense.png)

### CA-Pfsense-k emandako ziurtagiriak

| Ziurtagiria | Mota | CN | Erabilera |
| --- | --- | --- | --- |
| Cert-Pfsense | Zerbitzaria | pfsense.local | pfSense-ren administrazio-webgunea (webConfigurator) |
| CA-DMZ | Zerbitzaria | 192.168.20.10 | DMZko web zerbitzariaren HTTPSa |
| CA-intranet | Zerbitzaria | intfranet.biohealth.local | Intranetaren HTTPSa |
| Cert-VPNServer | Zerbitzaria | Cert-VPNServer | OpenVPN zerbitzaria |
| Cert-VPNClient | Erabiltzailea | Cert-VPNClient | OpenVPN bezeroa |
| CA-AccesoRemoto | Zerbitzaria | CA-AccesoRemoto | Urruneko sarbideko OpenVPN zerbitzaria |
| cert-vpnuser | Erabiltzailea | VPN-bezero | Urruneko sarbideko VPNaren erabiltzailea |

Ziurtagiri guztiak 10 urtez dira baliozkoak, eman zirenetik, 2026ko azaroa eta abendua artean.

![CA-Pfsense-k emandako ziurtagiriak](img/certificados.png)

### Proba

pfSense-ren administrazio-webgunea HTTPS bidez zerbitzatzen da, `https://pfsense.local` helbidean. Nabigatzaileak giltzarrapoa erakusten du inolako abisurik gabe: ziurtagiria CA-Pfsense-k sinatzen du, ekipoan inportatuta dagoena, eta izena ziurtagiriaren CNarekin bat dator.

- **Zergatik HTTPS**: administratzailearen kredentzialak eta suebakiaren konfigurazioa TLS bidez zifratuta bidaiatzen dute. Sarean inork ezin ditu irakurri edo aldatu.
- **Konfigurazioa**: ziurtagiriak System > Cert Manager atalean kudeatzen dira. Webgunearena System > Advanced > Admin Access atalean esleitzen da, HTTPS protokoloarekin.

![pfSense-ren webgunerako HTTPS sarbidea, giltzarrapoarekin](img/https.png)

## Berresteko puntuak

- Zein interfazetan entzuten duen Suricatak (DMZ, WAN edo hainbat).
- LAN eta LAB sareen tartea.
- Intranetaren ziurtagiriak `intfranet.biohealth.local` CNa du. Intranetak `intranet.biohealth.local` helbidean erantzuten badu, nabigatzaileak izen-errorea emango du eta ziurtagiria berriro eman beharko da.
