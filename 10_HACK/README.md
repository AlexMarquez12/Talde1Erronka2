Hacking Etikoa 
Dokumentu honetan, laborategi kontrolatu batean egindako bi sarbide-proba (pentesting) azaltzen dira: lehenengoa Metasploitable makinaren aurka, eta bigarrena Windows 7 makinaren aurka. Proba bakoitzean urrats berdinak jarraitu dira: informazio bilketa, ahultasunen bilaketa, ustiapen kontrolatua eta azkenik defentsa-neurrien proposamena.
1. ATALA — METASPLOITABLE


1.1. Proba-ingurunearen prestaketa eta sare-konfigurazioa
Auditoria isolatu eta kontrolatutako ingurune batean egin da, enpresako benetako sareari kalterik ez eragiteko. Horretarako, bi makina birtual sare-segmentu berean konektatu dira: erasotzailearen makina (Kali Linux) eta biktimaren makina (Metasploitable).
<img width="765" height="531" alt="image3" src="https://github.com/user-attachments/assets/ac827708-0700-4828-a46e-ff2498f56763" />
<img width="741" height="513" alt="image1" src="https://github.com/user-attachments/assets/ff5eec12-3592-496d-a563-13581324bf22" />


1.2. Informazio bilketa pasiboa
Lehenengo urratsean, teknika pasiboak erabili dira sareko trafikoa aztertzeko, biktimari pakete zuzenik bidali gabe eta segurtasun-alarmarik piztu gabe. Horretarako, Kali Linux-en Wireshark tresna abiarazi da, eth0 interfazean entzuten.

<img width="922" height="732" alt="image2" src="https://github.com/user-attachments/assets/58358ef7-a413-44ef-8519-32c91264fd9d" />

1.3. Eskaneatze aktiboa eta ahultasunen inbentarioa

Ondoren, teknika aktiboak erabili dira, Nmap tresnaren bidez sarea mapatzeko eta zerbitzu zaurgarriak aurkitzeko. Hiru urrats jarraitu dira:
1. Ekipo aktiboen bilaketa
sudo nmap -sn 192.168.50.0/24 komandoarekin, azpisarean piztuta zeuden ostalariak detektatu dira.

<img width="777" height="469" alt="image5" src="https://github.com/user-attachments/assets/7a6b479e-2315-454b-b84c-14a94862e148" />

2. Portuen eta zerbitzuen analisia
sudo nmap -sV -sC -O 192.168.50.20 komandoa exekutatuz, irekita zeuden portuak, zerbitzuen bertsio zehatzak eta sistema eragilea identifikatu dira.

<img width="751" height="572" alt="image4" src="https://github.com/user-attachments/assets/90038aaa-e849-4120-97ec-86eb95fe0963" />

3. Ahultasunen detekzioa
sudo nmap --script vuln 192.168.50.20 script-a erabiliz, ezagunak diren segurtasun-akatsak aurkitu dira.

<img width="761" height="592" alt="image7" src="https://github.com/user-attachments/assets/ad9dd14e-a03e-47f6-9663-0c2de106e0f4" />

1.4. Ustiapen kontrolatua
Atal honetan, aurkitutako ahultasunak baliatuz hiru proba egin dira: bi arrakastatsuak izan dira, eta bat, ez.
1. froga (Arrakastatsua): vsftpd 2.3.4 atzeko atea (21 portua)
Metasploit Framework (msfconsole) erabiliz, exploit/unix/ftp/vsftpd_234_backdoor modulua kargatu da, RHOSTS=192.168.50.20 eta LHOST=192.168.50.10 ezarriz. exploit agindua exekutatzean, Meterpreter saio bat ireki da, eta getuid zein sysinfo komandoekin root pribilegioak lortu direla egiaztatu da.

<img width="542" height="518" alt="image6" src="https://github.com/user-attachments/assets/1cce674d-1d5d-405a-aa7d-293a403f2d1f" />

2. froga (Arrakastatsua) eta post-ustiapena: bindshell zuzena (1524 portua)
Nmap-ek 1524/tcp portuan shell bat irekita zegoela detektatu zuenez, nc 192.168.50.20 1524 komandoaren bidez zuzenean konektatu da, inolako pasahitzik gabe. Barrura sartuta (whoami eta id komandoekin root dela egiaztatuta), post-ustiapeneko ekintza gisa, sistemako erabiltzaileen pasahitz zifratuak gordetzen dituen fitxategia irakurri da (cat /etc/shadow | head -n 5).

<img width="591" height="267" alt="image9" src="https://github.com/user-attachments/assets/1ab9c5e8-9de6-45b6-8a45-4834bfa6082c" />

3. froga (Ez-arrakastatsua): SSH sarbide-saiakera (22 portua)
Hirugarren proba gisa, SSH zerbitzuaren aurkako sarbide-saiakera kontrolatua egin da, ssh -oHostKeyAlgorithms=+ssh-rsa admin@192.168.50.20 komandoarekin. Hiru aldiz pasahitz okerra sartu ondoren, zerbitzariak konexioa blokeatu du, eta Permission denied (publickey,password) errorea itzuli du. Honek frogatzen du zerbitzu honetako autentifikazio-mekanismoak baimenik gabeko sarbidea ongi gelditzen duela.

1.5. Defentsa eta arintze-neurriak enpresaren azpiegituran
Auditoria amaitzeko, enpresako benetako zerbitzarietan (Ubuntu / pfSense) ezarritako segurtasun-neurriak egiaztatu dira, horrelako erasoak saihesteko:

* **Suebakia (Firewall – UFW / pfSense):** beharrezkoak ez diren portu guztiak itxi dira (`sudo ufw status verbose`), zerbitzu kritikoak bakarrik baimenduz (`443/tcp` HTTPS, `22/tcp` SSH, `1194/udp` OpenVPN) eta protokolo zaharkituak (FTP, Telnet) blokeatuz.
* **Intrusioak detektatzeko sistema (IDS – Suricata):** sareko trafikoa denbora errealean monitorizatzen da. Eskaneatzeak edo eraso-saiakerak gertatzen direnean, Suricatak alerta erregistratzen du (`/var/log/suricata/fast.log`), administratzaileari berehala jakinarazteko.
* **Protokolo zifratuak eta eguneraketak:** zerbitzu guztiak eguneratuta mantentzen dira eta komunikazioak zifratuta egiten dira (HTTPS SSL ziurtagiriekin, SFTP eta OpenVPN), informazioa testu argian ez bidaltzeko.

**Metasploitable makinan aurkitutako ahultasunen laburpena:**

| Ataka / Protokoloa | Zerbitzua eta bertsioa | Detektatutako ahultasuna | Larritasuna | Ondorioa / Arriskua |
| :--- | :--- | :--- | :---: | :--- |
| **1524/tcp** | Metasploitable root shell (`bindshell`) | Autentifikaziorik gabeko atzeko ate irekia (*backdoor*) | **Kritikoa (10.0)** | Urruneko `root` sarbide zuzena, berehalakoa, pasahitzik gabe. |
| **21/tcp** | FTP (`vsftpd 2.3.4`) | Atzeko ate ezaguna (`CVE-2011-2523`) | **Kritikoa (10.0)** | Urruneko kode-exekuzioa (RCE) `root` pribilegioekin. |
| **445/tcp** | Samba `smbd 3.0.20-Debian` | Bertsio zaharkitua, *"username map script"* ahultasuna | **Kritikoa (9.8)** | Sistemaren kontrol osoa urrunetik eskuratzea. |
| **512/513/514/tcp** | `rexecd` / `rlogin` / `rshd` | Urruneko exekuzio-zerbitzu zaharkituak eta zifratu gabeak | **Altua (8.5)** | Kredentzialik gabeko sarbidea eta trafikoa testu argian atzematea. |
| **3306/tcp** | MySQL `5.0.51a` | Datu-base zerbitzaria sare osora irekita, bertsio zaharkitua | **Altua (7.5)** | Datu-baseetara baimenik gabe sartzea eta informazioa lapurtzea. |
| **23/tcp** | Telnet | Komunikazio-protokoloa zifratu gabe | **Ertaina (6.5)** | Erabiltzaile-izenak eta pasahitzak sarean irakurtzea (*sniffing*). |
| **22/tcp** | OpenSSH | Saio-hasiera mugatua / pasahitz bidezko babesa aktibo | **Baxua / Segurua** | Baimenik gabeko saiakerak blokeatzen ditu (`Permission denied`). |

2. ATALA — WINDOWS 7
2.1. Makina zaurgarria sarean identifikatzea
Auditoretzarekin hasi aurretik, sarean benetan zein ekipo dauden aktibo egiaztatu da. Laborategiko segmentutik kanpo dagoen IP bat baztertu da (192.168.10.250, ez du erantzuten), eta benetako helburua baieztatu da (192.168.50.10/192.168.50.20), ICMP bidez 1-2 ms-ra eskuragarri dagoena.
<img width="698" height="338" alt="image12" src="https://github.com/user-attachments/assets/bf9b0dbc-33e9-471a-b13e-65fa228ef2ad" />
Makina zaurgarria laborategiko 192.168.50.0/24 barne-segmentuan dagoen Windows 7 bat da (build 7601, SP1). Ez du kanpoko sareetarako irteerarik edo esposiziorik, eta LANetik soilik sar daiteke bertara.
2.2. Zaurgarritasunen auditoretza (kutxa zuria)
2.2.1. Auditoretzaren helburuak eta mugak
192.168.50.0/24 segmentuaren barruan dagoen 192.168.50.20 hosta ebaluatzen da: bere sare-ataka eta zerbitzu guztiak, erakusten duen IIS web-zerbitzaria eta SMB zerbitzua. Helburua pentesting fasera pasatu aurretik ustia daitezkeen zaurgarritasunak identifikatzea da.
2.2.2. Informazio bilketa
Eskaneatze osoa Nmap bidez egin da (-sV -sC -O --script smb-vuln*), irekitako atakak, zerbitzuen bertsioak eta sistema eragilea identifikatzeko:
<img width="661" height="462" alt="image10" src="https://github.com/user-attachments/assets/a4935522-8534-4c9a-86d6-42e0ff62de51" />

Web-zerbitzuaren analisia Nikto erabiliz egin da; bertan, segurtasun-goiburuak falta direla eta hainbat HTTP metodo gaituta daudela ikusten da:
<img width="684" height="468" alt="image11" src="https://github.com/user-attachments/assets/3c68bb6c-e7fb-43e2-9914-050df8565400" />

2.2.3. Analisia eta larritasunaren araberako sailkapena
Nmap-en smb-vuln scriptek hostaren zaurgarritasunik larriena baieztatzen dute:
<img width="660" height="495" alt="image13" src="https://github.com/user-attachments/assets/5f7c5275-9e04-4417-88ee-cbb75d060743" />

Fase honetako aurkikuntzen sailkapena:
Larritasun ALTUA — MS17-010 / EternalBlue (CVE-2017-0143): urruneko kode-exekuzioa SMBv1 protokoloan, autentifikaziorik gabe.
Larritasun ERTAINA — pasahitz ahula kontu lokalean (pentesting fasean baieztatua).
Larritasun BAXUA — segurtasun-goibururik eza eta beharrezkoak ez diren HTTP metodoak IIS 7.5ean (Niktok detektatua).
2.3. Pentesting-a: ustiapena, post-ustiapena eta defentsa
Ustiapena zaurgarritasun bat aktiboki aprobetxatzean datza, baimenik gabeko sarbidea lortzeko; post-ustiapena, berriz, sisteman sartu ondoren egiten diren ekintzak dira (pribilegioak igotzea, informazioa ateratzea, iraunkortasuna...). Jarraian, makina zaurgarriaren aurka egindako probak azaltzen dira.
2.3.1. SMB kredentzialen indar gorria (Hydra)
Hiztegi bat sortu da printf erabiliz, eta SMB zerbitzuari erasotu zaio Hydrarekin, vboxuser erabiltzailearen aurka:

<img width="738" height="390" alt="image14" src="https://github.com/user-attachments/assets/0e6e68a2-2fda-429c-be67-8c829d58aa12" />

2.3.2. EternalBlue / MS17-010 ustiapena eta post-ustiapena (Metasploit)
Aurreko fasean baieztatutako zaurgarritasuna ustiatuz, SYSTEM pribilegioak dituen Meterpreter saio bat lortu da; ondoren, hashdump exekutatu da post-ustiapeneko ekintza gisa:
<img width="641" height="322" alt="image15" src="https://github.com/user-attachments/assets/5a9b1e6f-73a8-41da-9829-7e83080c2472" />
2.3.3. Proposatutako defentsa-neurriak
MS17-010 adabakia aplikatzea edo SMBv1 desgaitzea segmentuko host guztietan.
Pasahitz sendoak behartzea eta saiakera oker askoren ondoren kontuak blokeatzeko politika ezartzea.
IIS eguneratzea eta gomendatutako segurtasun-goiburuak gehitzea (CSP, HSTS, X-Content-Type-Options, etab.).
Makina zaurgarria bere VLAN propioan segmentatzea, enpresako beste aktiboetara sarbiderik izan ez dezan.
