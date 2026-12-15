[hardware_dokumentazioa (2).md](https://github.com/user-attachments/files/36370833/hardware_dokumentazioa.2.md)
# Hardware Oinarriak — Dokumentazio Teknikoa

## 1. Enpresako Hardware, Software eta Lizentzien Azterketa eta Aurrekontua (IE1 / IE3i)

Uni Center enpresaren IT azpiegitura ezartzeko, bi lan-ingurune bereizi dira: erabiltzaileen lanpostu estandarrak (administrazioa eta bulegotika) eta Datuak Prozesatzeko Zentroko (DPZ / CPD) zerbitzari-azpiegitura. Aukeraketa egiterakoan, errendimendua, fidagarritasuna, lizentzien kostua (software librea lehenetsiz zerbitzarietan) eta eraginkortasun energetikoa kontuan hartu dira.

### 1.1. Hardware eta Software Inbentarioa eta Kostuen Taula

| Kategoria | Elementua / Modeloa | Ezaugarri Teknikoak | Lizentzia Mota | Kopurua | Unitateko Prezioa | Guztira |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: |
| **Zerbitzariak (DPZ)** | Rack Zerbitzaria (Dell PowerEdge R450 edo baliokidea) | Intel Xeon Silver, 64 GB RAM ECC, 4x 2 TB SAS HDD (RAID 5), elikadura-iturri erredundantea (*Hot-Swap*) | Hardwarea | 2 | 2.450 € | 4.900 € |
| **Biltegiratze Sistema** | NAS / SAN Biltegiratze-unitatea | 4 badiako euskarria RAID 5 konfigurazioarekin (6 TB erabilgarri + 2 TB paritatea) | Hardwarea | 1 | 680 € | 680 € |
| **Babes Elektrikoa** | SAI / UPS On-Line (APC Smart-UPS 2200VA) | 2200 VA / 1980 W, uhin sinusoidal purua, baterien kudeaketa adimenduna | Hardwarea | 1 | 890 € | 890 € |
| **Bezero Ekipoak** | Lanpostu Estandarra (HP ProDesk / Lenovo ThinkCentre) | Intel Core i5, 16 GB RAM DDR4, 512 GB NVMe SSD, 24" Full HD monitorea | Hardwarea | 10 | 720 € | 7.200 € |
| **Lanpostu Egokituak** | Ikusmen murriztuko langileentzako ekipamendua | 32" 4K kontraste handiko monitorea, letra handiko/Braille teklatua, bozgorailu/aurikularrak | Hardwarea | 2 | 1.150 € | 2.300 € |
| **Zerbitzari SO** | Ubuntu Server 20.04 / 22.04 LTS | Linux nukleoa, RAID kudeaketa (`mdadm`), Samba fitxategi-zerbitzaria eta Docker | Librea (GPL) | 2 | 0 € | 0 € |
| **Bezero SO** | Windows 11 Pro (OEM / Bolumen lizentzia) | Active Directory domeinuan integratzeko prest, BitLocker eta urruneko kudeaketa | Jabeduna | 12 | 145 € | 1.740 € |
| **Inbentario eta Ticketing** | GLPI + GLPI Agent | Aktiboen inbentario automatizatua eta gorabeheren kudeaketa | Librea (GPLv2) | 1 | 0 € | 0 € |
| **Irudien Kudeaketa** | Clonezilla Live / Windows System Image | Disko eta partizioen klonazioa eta sare bidezko berreskurapena | Librea (GPL) | 1 | 0 € | 0 € |
| **Bulegotika** | LibreOffice / Microsoft 365 | Testu-prozesadorea, kalkulu-orriak eta aurkezpenak | Librea / Jabeduna | 12 | 0 € | 0 € |
| **GUZTIRA** | | | | | | **17.710 €** |

### 1.2. Ikusmen Murriztua duten Bi Langileen Lanpostuen Egokitzapena (IE1d / IE1h)

Enpresa berriko ikusmen murriztua duten bi langileen lanpostuak erabilgarritasun- eta ergonomia-irizpideetara egokitu dira:

* **Pantaila eta bistaratzea:** 32 hazbeteko 4K UHD monitoreak jarri dira (pantaila-handitzailearekin pixelazioa saihesteko), distira eta kontraste altuko konfigurazioarekin eta beso artikulatuarekin (distantzia eta altuera erregulatzeko).
* **Periferiko egokituak:** Kontraste handiko teklatuak (letra beltzak hondo horiaren gainean) eta Braille lerro/teklatu osagarria ezarri dira.
* **Sistema eragilearen irisgarritasun-aukerak (Windows 11):**
  * **Windows Lupa (Magnifier)** aktibatu da pantailaren eremuak handitzeko (`Win` + `+`).
  * **Narratzailea (Narrator)** eta **NVDA** (kode irekiko pantaila-irakurgailua) konfiguratu dira testuak ahots bidez irakurtzeko.
  * **Kontraste handiko gaia (High Contrast Theme)** eta kurtsore handiagoa/koloreztatua ezarri dira sistema eragilean.

## 2. Datuak Prozesatzeko Zentroaren (DPZ) Hardwarea eta Biltegiratze Erredundantea (IE4)

### 2.1. DPZaren Segurtasun Fisikoa, Ingurumen-baldintzak eta Elikadura (IE4d / IE4e)

Zerbitzari nagusien jarraikortasuna bermatzeko, DPZ gela ondorengo baldintzekin diseinatu da:

* **Segurtasun fisikoa:** Sarbide mugatuko gela itxia (txartel edo giltza bidezko sarbide-kontrolarekin), rack armairu itxiak eta suteen aurkako detekzio- eta itzaltze-sistema (gas geldoa erabiliz ekipamendu elektronikoa ez kaltetzeko).
* **Ingurumen-baldintzak:** Giro-tenperatura 18 °C eta 22 °C artean mantentzen da klimatizazio-sistema erredundantearen bidez, eta hezetasun erlatiboa % 45–55 artean kontrolatzen da elektrizitate estatikoa eta kondentsazioa saihesteko.
* **Elikadura eta SAI (UPS):** Zerbitzari bakoitzak elikadura-iturri erredundantea du (*Hot-Swap*, beroan ordezkagarria). Horrez gain, SAI On-Line (2200VA) bat konektatu da tentsio-gorabeherak iragazteko eta argindarra joanez gero zerbitzariei autonomia emateko, sistema modu ordenatuan itzali ahal izateko datu-galerarik gabe.

### 2.2. NAS Biltegiratze Sistema eta RAID 5 Ezarpena (IE4f / IE4g)

Enpresako segurtasun-kopiak, software-gidak eta ekipoen berreskuratze-irudiak biltegiratzeko, RAID 5 sistema ezarri da Ubuntu zerbitzarian (`192.168.10.178`), 3 diskoko multzoarekin (`mdadm` erabiliz):

* **Justifikazio teknikoa:** RAID 5 arkitekturak datuak eta paritate-informazioa disko guztietan banatzen ditu (*striping with distributed parity*). Horri esker, disko fisiko batek huts egiten badu ere, sistemak lanean jarraitzen du daturik galdu gabe, eta disko berria beroan (*Hot-Swap*) konektatzean array-a automatikoki berreraikitzen da.
* **Ezarpen-prozedura (Ubuntu Server):**
  1. Diskoak prestatu eta RAID 5 array-a sortu da komando honekin:
     ```bash
     sudo mdadm --create --verbose /dev/md0 --level=5 --raid-devices=3 /dev/sdb /dev/sdc /dev/sdd
     ```
  2. Fitxategi-sistema sortu da (`sudo mkfs.ext4 /dev/md0`) eta `/mnt/nas_raid5` direktorioan muntatu da modu iraunkorrean (`/etc/fstab` fitxategian UUID bidez konfiguratuta).
  3. Samba zerbitzaria konfiguratu da (`/etc/samba/smb.conf`), `/mnt/nas_raid5` karpeta sare lokalean (`Pertsonala1`, `192.168.10.0/24`) `NAS_SegurtasunKopiak` izenarekin partekatzeko, enpresako ekipoek berreskuratze-irudiak zuzenean bertan gorde ditzaten.

<img width="715" height="562" alt="hardware" src="https://github.com/user-attachments/assets/dc6e1eca-0d5d-42ea-8276-c13b1aee7adc" />


<img width="780" height="382" alt="hardware2" src="https://github.com/user-attachments/assets/2c2d4e8f-1c38-4913-a1ff-d4921cdfac05" />


## 3. Oinarrizko Softwarea Berreskuratzeko Irudiak (IE3)

Ekipo bat matxuratzen denean edo sistema eragilea hondatzen denean zerbitzua ahalik eta azkarren leheneratzeko, instalazio estandar bat hutsetik egin beharrean, aurrez konfiguratutako berreskuratze-irudiak sortu eta NAS zerbitzarian (`\\192.168.10.178\NAS_SegurtasunKopiak`) biltegiratu dira.

* **Irudien sorrera eta biltegiratzea (IE3a – IE3e):**
  * **Bezero-ekipoak (Windows 11):** Sistema eragilea, kontrolatzaileak, bulegotika-paketea eta GLPI agentea instalatu ondoren, sistemaren irudia sortu da eta sare bidez zuzenean NAS biltegiratze erredundantean gorde da.
  * **Zerbitzari nagusiak:** Zerbitzarien oinarrizko konfigurazioaren irudiak sortu dira Clonezilla / disko-irudi tresnen bidez, eta `/mnt/nas_raid5` direktorioan gorde dira segurtasun-kopia gisa.
* **Berreskuratze-prozedura (IE3c / IE3f):**
  1. Ekipo bat leheneratzeko, abiarazte-sekuentzia (*Boot Order* BIOS/UEFI-n) aldatzen da saretik (PXE) edo berreskuratze-euskarritik (USB / Clonezilla ISO) abiarazteko.
  2. Sareko `\\192.168.10.178\NAS_SegurtasunKopiak` biltegia muntatzen da eta gordetako irudia disko lokalean leheneratzen da, ekipoa minutu gutxitan produkzioan utziz.

<img width="652" height="221" alt="hardware3" src="https://github.com/user-attachments/assets/99e51deb-ca49-48a5-b72f-4dfda5705bc9" />


## 4. Hardware eta Software Inbentario Automatizatua — GLPI (IE4h / IE3i)

Enpresako ekipo guztien osagaiak (prozesadorea, memoria, diskoak, sare-txartelak) eta instalatutako softwarea modu zentralizatuan kontrolatzeko, GLPI inbentario-sistema ezarri da.

* **GLPI Zerbitzaria:** Ubuntu Server makinan (`192.168.10.178`) zabaldu da Docker edukiontzi bidez (`diouxx/glpi`), web bidezko kudeaketa-panela 80 portuan eskainiz.
* **GLPI Agenteak:**
  * Ubuntu zerbitzarian `glpi-agent` instalatu eta konfiguratu da (`/etc/glpi-agent/agent.cfg` fitxategian `server = http://127.0.0.1/front/inventory.php` ezarriz).
  * Windows 11 bezero-ekipoan (`192.168.10.76`) `GLPI-Agent` instalatu da `http://192.168.10.178/front/inventory.php` helbidera bideratuta.
* **Egiaztapena:** Agenteek inbentarioa bidali ondoren, GLPIko **Aktiboak → Ordenagailuak** atalean bi ekipoen hardware-ezaugarri zehatzak eta instalatutako programen zerrenda automatikoki erregistratuta geratu dira.

<img width="1162" height="777" alt="image" src="https://github.com/user-attachments/assets/4e934c25-b883-411c-be5d-a0927ac7514d" />

<img width="848" height="428" alt="image (1)" src="https://github.com/user-attachments/assets/e51fd9e2-126c-4fba-9f8e-82628f654caf" />
