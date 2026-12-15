# JASANGARRITASUN PLANA: BIOHEALTH (2. ERRONKA)

* **Erakundea:** BioHealth (`biohealth.local` + erositako enpresa)
* **Egileak:** Gaizka Arandia, Suhar Prieto, Alex Marquez, Garazi Bernal
* **Data:** 2026ko azaroaren 26a
* **Zentroa:** Uni Eibar-Ermua (SISA2)
* **Eremua:** Azpiegitura teknologikoaren zabalkuntza eta "Laborategia 1" ingurumen-monitorizazioa (`lecturas_sensores.json`)

---

## 1. Laburpen Exekutiboa eta Datuen Analisi Teknikoa

BioHealth enpresak beste enpresa bat erosi ondoren, bere azpiegitura teknologikoa zabaldu du erabilgarritasun altua (`pve01` + `pve02` klusterra), biltegiratze zentralizatua (`nas01`, DFS), segurtasun perimetrala (`fw01`, Suricata, OpenVPN) eta ingurumen-monitorizazioa (`sentsorea.10.60`: ESP32 + DHT22 + zarata/ur sentsoreak) integratuz.

`lecturas_sensores.json` fitxategian jasotako 160 neurketa errealen (2026-11-25 eta 2026-11-26) analisiak oinarri enpirikoa ematen dio jasangarritasun-plan honi:

| Parametroa | 2026-11-25 (13:07 - 13:15) | 2026-11-26 (08:35 - 08:40) | Diagnostiko Teknikoa eta Jasangarritasun Inpaktua |
| :--- | :--- | :--- | :--- |
| **Tenperatura** | 26,2 °C - 26,3 °C | 23,7 °C - 24,5 °C | Azaroaren 25ean erosotasun- eta hozte-muga optimotik (21-24 °C) gora egon zen; energia-xahuketa klimatizazioan. |
| **Hezetasuna** | % 36,0 - % 36,3 | % 42,1 - % 43,4 | Azaroaren 25ean giro lehorregia (% 40tik behera); azaroaren 26an maila optimoan egonkortu zen. |
| **Zarata (`db_aprox`)** | Oinarria: 35-41 dB<br>Pikoa: 61,0 dB | Oinarria: 35-41 dB<br>Pikoak: 95,0 dB (3 aldiz) | 85 dB-tik gorako 3 gertakari puntual (08:36:15, 08:36:56, 08:40:08) lan-osasunerako arriskutsuak dira. |
| **Ur-maila (`nivel_agua`)** | 0.0 -> 22.0 (`agua_raw`: 126) | 0.0 -> 6.0 (`agua_raw`: 35) | Ur-presentzia edo kondentsazio-isuriak detektatu dira; berehalako alerta-sistemak uholdeak eta ur-galerak saihesten ditu. |

---

## 2. Jasangarritasunaren Hiru Alderdiak — ESG (JASAN: IE1)

### 2.1. Ingurumen-alderdia (Ekologikoa)

* **Klimatizazioaren eta energia-kontsumoaren optimizazioa:** `sentsorea.10.60` gailuak jasotako datuei eta CPDko kontsumoaren neurketari (kWh/orduko) esker, hozte- eta berokuntza-sistemak automatikoki doitzen dira. Azaroaren 25ean atzemandako 26,3 °C-ko tenperatura zuzenduz, gehiegizko energia-kontsumoa eta karbono-emisioak murrizten dira.
* **Ur-baliabideen babesa:** "Laborategia 1" gelan instalatutako ur-sentsoreak (`nivel_agua`) 22.0-ko maila maximoa detektatu zuen azaroaren 25ean (13:14:31) eta 6.0-ko pikoa azaroaren 26an (08:37:55). Detekzio goiztiar honek ur-ihesak geldiaraztea eta azpiegitura kritikoa (`pve01`, `pve02`, `nas01`) babestea ahalbidetzen du.
* **Birtualizazioa eta kontsumo baxuko hardwarea:** Zerbitzu ugari (`intra`, GLPI, Nextcloud, `www`, Jitsi) bi Proxmox nodotan birtualizatzeak zerbitzari fisiko gehiago erostea saihesten du, eta ESP32 mikrokontroladoreak energia-kontsumo oso baxua du (`lecturas_sensores.json`).

### 2.2. Gizarte-alderdia (Soziala)

* **Aniztasun funtzionala eta lanpostu egokituak:** Erositako enpresako (`192.168.30.0/24`) ikusmen murriztua duten 2 langilerentzat lanpostuak egokitu dira (27"-ko pantailak, teklatu egokituak, Lupa, NVDA pantaila-irakurgailua eta kontraste handia). Era berean, `intra.biohealth.local` intranetak kontraste egokia eta letra-tamaina handitzeko aukera eskaintzen ditu.
* **Lan-osasuna eta segurtasun akustikoa:** Azaroaren 26an erregistratutako 95,0 dB-ko hiru zarata-pikoek entzumen-arriskua adierazten dute. Datu horietan oinarrituta, zarata sortzen duten ekipoak isolatzeko eta norbera babesteko ekipamenduak (NBE) ezartzeko protokoloa aktibatu da.
* **Telelana eta kontziliazioa:** OpenVPN (`10.8.0.0/24`) eta RADIUS (`dc01`) bidezko urruneko sarbide zifratuak etxetik segurtasunez lan egitea ahalbidetzen du, langileen ongizatea hobetuz.

### 2.3. Gobernantza-alderdia (Ekonomikoa eta Kudeaketa)

* **Software librea eta efizientzia ekonomikoa:** 1. erronkako 5 makina berrerabili dira eta software librea lehenetsi da (pfSense CE, Proxmox, TrueNAS SCALE, MariaDB, Samba, OpenVPN, Suricata, NVDA), ordainpeko lizentziak Windows Server (`dc02`) beharretara soilik mugatuz.
* **Gardentasuna eta datuen gobernantza:** Sentsoreen datuak `db01` zerbitzarian prozedura bidez soilik (`rol_app -> EXECUTE`) gordetzen dira osotasuna bermatzeko, eta `intra.biohealth.local` intranetean grafiko bidez argitaratzen dira langile guztien eskura.
* **Segurtasun arautua:** Bi enpresen integrazioa (`biohealth.local` eta erositako domeinua) egitura mantenduz eta bi noranzko konfiantzarekin egin da, eta segurtasun-auditoriak (Suricata IDS/IPS, Kutxa Zuriko pentesting-a) dokumentatu dira.

---

## 3. 2030 Agendako Garapen Jasangarrirako Helburuekin (GJH) Erlazioa (JASAN: IE1)

BioHealth-en proiektuak 2030 Agendako 17 GJH guztiei eta haien xede espezifikoei egiten die ekarpena:

| GJH | Xede Espezifikoa (Meta) | BioHealth Proiektuan eta Datuetan duen Aplikazio Zuzena |
| :--- | :--- | :--- |
| **1. Pobrezia desagertzea** | 1.4 Xedea (Baliabideetarako sarbidea) | Hardwarea berrerabiltzeak eta software librea lehenesteak (0 € lizentzia libreetan) kostuak murrizten ditu, enpresaren sendotasuna eta enplegua bermatuz. |
| **2. Goserik ez** | 2.4 Xedea (Ekoizpen jasangarria) | ESP32 + DHT22 sentsorizazio-sistema osasun-elikagaien eta nutrizio-produktuen biltegietan aplika daiteke tenperatura/hezetasun galerak saihesteko. |
| **3. Osasuna eta ongizatea** | 3.9 Xedea (Kutsadurak eragindako gaixotasunak murriztea) | Laborategiko 95,0 dB-ko zarata-pikoak detektatzeak eta tenperatura/hezetasuna (23,7-26,3 °C) kontrolatzeak langileen osasun fisikoa eta akustikoa babesten du. |
| **4. Kalitatezko hezkuntza** | 4.4 Xedea (Gaitasun teknikoak) | Uni Eibar-Ermuako SISA2ko ikasleek garatutako proiektua da, gaitasun teknologiko aurreratuak eta jasangarritasun-irizpideak uztartuz. |
| **5. Genero-berdintasuna** | 5.5 Xedea (Aukera-berdintasuna) | BioHealth-eko sail guztietan (Zuzendaritza, Medikuntza, Erizaintza, Informatika) rol eta baliabide teknologikoetarako sarbide parekidea bermatzen da. |
| **6. Ur garbia eta saneamendua** | 6.4 Xedea (Uraren erabilera eraginkorra) | `nivel_agua` (22.0raino iritsi dena) eta `agua_raw` sentsoreek ur-ihesak berehala antzematen dituzte, ur-kontsumoa eta alferrikako galerak murriztuz. |
| **7. Energia eskuragarria eta ez-kutsatzailea** | 7.3 Xedea (Energia-eraginkortasuna) | CPDko kontsumoa kWh/orduko neurtzeak, ESP32 kontsumo baxuko plaka erabiltzeak eta 26,3 °C-ko datuen araberako hozteak eraginkortasuna hobetzen dute. |
| **8. Lan duina eta hazkunde ekonomikoa** | 8.2 eta 8.8 Xedeak (Berrikuntza eta lan-segurtasuna) | Lan-ingurune segurua (zarata kontrolatuta, lanpostu egokituak) eta berrikuntza teknologikoaren bidezko produktibitate jasangarria sustatzen ditu. |
| **9. Industria, berrikuntza eta azpiegitura** | 9.4 Xedea (Azpiegitura jasangarriak) | Erabilgarritasun altuko klusterra (`pve01` + `pve02`), 5 zonako sare segmentatua (`fw01`) eta IoT monitorizazioa ezarri dira azpiegitura erresilientea sortuz. |
| **10. Desberdintasunak murriztea** | 10.2 Xedea (Gizarteratzea eta laneratzea) | Ikusmen murriztuko 2 langileen lanpostuak egokitzeak (NVDA, lupa, 27" pantailak, intranet irisgarria) aukera-berdintasun erreala bermatzen du. |
| **11. Hiri eta komunitate jasangarriak** | 11.6 Xedea (Hirietako ingurumen-inpaktua) | OpenVPN bidezko telelanak eguneroko joan-etorriak eta trafiko-kutsadura gutxitzen ditu, eta eraikin adimendunen kudeaketak hiri-inpaktua txikitzen du. |
| **12. Ekoizpen eta kontsumo arduratsuak** | 12.2 eta 12.5 Xedeak (Baliabideak eta hondakinak) | 1. erronkako 5 makina berrerabiltzeak eta RAEE hondakinen kudeaketa arautuak baliabide naturalen erabilera eta zabor elektronikoa murrizten ditu. |
| **13. Klimaren aldeko ekintza** | 13.2 Xedea (Klima-aldaketaren aurkako neurriak) | Zerbitzariak birtualizazioan kontsolidatzeak eta klimatizazioa sentsoreen datuetara doitzeak enpresaren berotegi-efektuko gasen (BEG) emisioak jaisten ditu. |
| **14. Urpeko bizitza** | 14.1 Xedea (Itsas kutsadura prebenitzea) | Osasun-laborategiko (Laborategia 1) ur-isurketen kontrol goiztiarrak produktu kimiko edo biologikoak saneamendu-sarera eta itsasora iristea eragozten du. |
| **15. Lehorreko ekosistemak** | 15.5 Xedea (Biodibertsitatea babestea) | Ekipo elektroniko berrien erosketa ezinbestekora mugatzeak (`pve02`, `nas01`) mineralen meatzaritzak eragindako ekosistemen degradazioa arintzen du. |
| **16. Bakea, justizia eta erakunde sendoak** | 16.6 Xedea (Erakunde garden eta eraginkorrak) | Segurtasun-protokolo zorrotzek (HTTPS, FTPS, Suricata, datu-baseko prozedurak) datu medikoen babesa eta kudeaketa gardena bermatzen dituzte. |
| **17. Helburuak lortzeko aliantzak** | 17.17 Xedea (Aliantzak sustatzea) | Erosketa-prozesuan bi enpresen (`biohealth.local` eta erositako enpresa) arteko lankidetza teknologikoa eta ezagutza-transferentzia gauzatu da. |

---

## 4. Ekonomia Zirkularra: Ekipo Elektronikoen Berrerabilera Prozesu Arautua (JASAN: IE4)

BioHealth-en Jasangarritasun Planaren barruan, ekipo elektronikoen bizi-zikloa luzatzeko 5 faseko prozesu arautu eta derrigorrezkoa ezarri da erosketa berri ororen aurretik (`lecturas_sensores.json`):

### 1. Fasea: Inbentarioa eta Ebaluazio Teknikoa
* Astero sareko inbentario automatizatua exekutatzen da erakundeko gailu guztien egoera, erabilera-maila eta osagaiak erregistratzeko.
* Ekipo bat ordezkatu aurretik, informatika-sailak diagnostiko teknikoa egiten du berrerabilgarria den zehazteko.

### 2. Fasea: Azpiegitura Nagusiaren Berrerabilera Zuzena (1. Erronka -> 2. Erronka)
* Erosketa berriak egin beharrean, 1. erronkako 5 zerbitzari/makina egokitu eta berrerabili dira azpiegitura berrian:
  * **`fw01` (`.10.1`):** Suebaki izatetik OpenVPN eta Suricata (IDS/IPS) gehitzera.
  * **`dc01` (`.10.10`):** Domeinu-kontrolatzaile izatetik RADIUS eta DFS zerbitzuak hartzera.
  * **`srv-lnx01` (`.10.11`):** Samba fitxategi-zerbitzari izateaz gain, Proxmox klusterreko QDevice (3. botoa) bihurtu da.
  * **`pve01` (`.10.20`):** Nodo bakar izatetik erabilgarritasun altuko klusterreko 1. nodo izatera.
  * **`db01` (`.10.30`):** Prozedura bidezko segurtasunarekin eta sentsoreen datu historikoekin zabaldu da.
* Erositako enpresaren azpiegitura (`dc02` eta sareko inprimagailua) mantendu eta integratu da.

### 3. Fasea: Osagaien Birziklapen Internoa (Harvesting eta Upcycling)
* **Biltegiratzea eta memoria:** Enpresako ordenagailu zaharretatik berreskuratutako disko gogorrak eta RAM moduluak `nas01` (TrueNAS SCALE) biltegian eta Proxmox nodoetako RAID 1 konfigurazioetan berrerabili dira.
* **IoT Sentsore Modularrak:** `sentsorea.10.60` (ESP32, DHT22, zarata- eta ur-sentsoreak) soldadurarik gabeko konektore modularrekin muntatu da; laborategiko proba amaitzean, desmuntatu eta BioHealth-eko biltegi edo hozkailu medikoetan berrerabiliko da (`lecturas_sensores.json`).

### 4. Fasea: Bigarren Bizitza (Downcycling Kontrolatua)
* Windows sistema berrietarako potentzia nahikorik ez duten ekipo bezeroei Linux sistema arinak instalatzen zaizkie, harrera-guneetako kontsulta-terminal edo sareko monitorizazio-pantaila gisa erabiltzeko.

### 5. Fasea: Ziurtatutako RAEE / WEEE Kudeaketa
* Berrerabili ezin diren osagai matxuratuak (adibidez, herdoildutako ur-sentsoreak edo hondatutako elikadura-iturriak) enpresako puntu garbian sailkatzen dira eta baimendutako RAEE kudeatzaile bati entregatzen zaizkio, berreskuratze-ziurtagiria jasoz.

---

## 5. Ekipo Elektronikoen eta Osagaien Kutsadura-Aztarna (JASAN: IE4)

BioHealth-en azpiegitura teknologikoa osatzen duten osagai elektroniko desberdinen kutsadura-aztarna (karbono-, ur- eta toxikotasun-aztarna) aztertu da bizi-ziklo osoan zehar:

| Ekipoa / Osagaia | Material Kritikoak eta Toxikoak | Kutsadura-Aztarnaren Analisia (Fabrikazioa, Erabilera eta Amaiera) |
| :--- | :--- | :--- |
| **Zerbitzariak eta Biltegiratzea** (`pve01`, `pve02`, `nas01`, `dc01`, `dc02`) | Lur arraroak (neodimioa HDD imanetan), urrea, kobrea, eztainua, litioa (CMOS bateriak) eta aluminioa. | **Fabrikazio-aztarna altua:** Lur arraroen meatzaritzak lurzorua eta ur-ibilguak azidotzen ditu.<br>**Erabilera-aztarna:** 10 makina 24/7 piztuta egoteak etengabeko elektrizitate-kontsumoa eta zeharkako $CO_2$ emisioak sortzen ditu. |
| **Mikrokontroladorea (ESP32) eta PCB Plakak** | Silizio purua, erretxina epoxikoa, kobrea eta suaren aurkako bromodun konposatuak. | **Ur-aztarna altua:** Siliziozko mikrotxipak ekoizteko ur ultragarbi kantitate handiak eta energia intentsiboa behar dira. Erretzean gas bromodun toxikoak askatzen ditu. |
| **Ingurumen-Sentsoreak** (DHT22, Zarata, Ur-maila) | Polimero plastikoak (ABS/PVC), elementu piezoelektrikoak eta kobrezko pista agerikoak. | **Uraren kutsadura zuzena:** Ur-sentsoreak (`nivel_agua`) urarekin kontaktuan egotean (22.0 mailara iritsi zenean bezala) elektrolisia jasaten du, kobre-ioiak uretara askatuz. Plastikoek mikroplastikoak sortzen dituzte. |
| **Lanpostu Egokituak eta Periferikoak** (27" pantailak, inprimagailua) | Kristal likidoa (LCD/LED), gas fluorodunak ($NF_3, SF_6$), PVC kableak eta toner-hautsa. | **Karbono- eta hondakin-aztarna:** Pantaila handien fabrikazioan berotegi-efektuko gas indartsuak isurtzen dira. Inprimagailuko toner-kartutxoek partikula kutsatzaileak eta plastiko konposatuak sortzen dituzte. |

### Kutsadura-Aztarna Murrizteko Neurri Teknikoak (Ekintza Plana)

1. **Lagin-tasa optimizatzea (`lecturas_sensores.json`):** Gaur egun ESP32 sentsoreak datuak 2 segundoro bidaltzen ditu Wi-Fi bidez (`13:07:16`, `13:07:18`, `13:07:20`...). Tenperatura eta hezetasuna 60 segundoro bidaltzera igaroz eta ESP32aren *Deep Sleep* modua aktibatuz (zarata- eta ur-alertak etenaldien bidez mantenduz), energia-kontsumoa % 80 baino gehiago murrizten da.
2. **Paperik gabeko bulegoa (DFS + Intraneta):** Dokumentazio eta komunikazio guztiak `\\biohealth.local\Mintegiak` eta `intra.biohealth.local` bidez zentralizatuta, inprimagailuaren toner- eta paper-aztarna minimizatzen da.
3. **Bero-korridoreen eta klimatizazioaren kontrol automatikoa:** `db01` datu-baseko tenperatura-atalaseak ($>25\text{ °C}$) erabiliz, CPDko hozte-sistema behar denean soilik aktibatzen da, elektrizitate-kontsumoa optimizatuz.
