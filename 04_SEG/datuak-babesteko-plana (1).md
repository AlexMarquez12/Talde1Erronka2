# Datuak babesteko plana (DBLO): BioHealth

BioHealth-ek osasun-datuak tratatzen ditu, eta DBEOk (RGPD) kategoria berezitzat hartzen ditu. Horregatik, babes-maila gorena behar du, baita datuak babesteko ordezkari bat eta segurtasun-neurri indartuak ere.

## Aurkibidea

1. [Aplikatu beharreko legeria](#aplikatu-beharreko-legeria)
2. [Tratatzen diren datuak eta babes-maila](#tratatzen-diren-datuak-eta-babes-maila)
3. [Segurtasun-neurriak](#segurtasun-neurriak)
4. [Datuetara sarbidea duten barneko eta kanpoko langileak](#datuetara-sarbidea-duten-barneko-eta-kanpoko-langileak)
5. [Non gordetzen diren datuak eta ekipoak](#non-gordetzen-diren-datuak-eta-ekipoak)
6. [Interesdunen eskubideak eta segurtasun-arrakalak](#interesdunen-eskubideak-eta-segurtasun-arrakalak)
7. [Datuak Babesteko Euskal Agintaritza](#datuak-babesteko-euskal-agintaritza)

Lotutako dokumentuak: [pfSense-ren segurtasun-dokumentazioa](segurtasun-dokumentazioa-pfsense.md) eta [Kontingentzia-plana](kontingentzia-plana.md).

## Aplikatu beharreko legeria

| Araua | Zer eskatzen dio BioHealth-i |
| --- | --- |
| (EB) 2016/679 Erregelamendua, Datuak Babesteko Erregelamendu Orokorra (DBEO / RGPD) | Tratamenduaren printzipioak, oinarri juridikoa, segurtasuna (32. art.), arrakalen jakinarazpena (33. art.), osasun-datuak kategoria berezi gisa (9. art.) |
| 3/2018 Lege Organikoa, Datuak Babesteko Lege Organikoa (DBLO / LOPDGDD) | DBEO Espainiara egokitzen du; osasun-zentroei datuak babesteko ordezkaria izatera behartzen die (34. art.) eta langileen eskubide digitalak arautzen ditu |
| 41/2002 Legea, pazientearen autonomiari buruzkoa | Historia klinikoaren edukia, sarbidea eta kontserbazioa (gutxienez 5 urte altatik aurrera) |
| 34/2002 Legea, LSSI | Enpresaren webguneko lege-informazioa eta cookieak |
| 16/2023 Legea, Datuak Babesteko Euskal Agintaritzari buruzkoa | Euskal zerbitzu publikoei lotutako tratamenduei soilik aplikatzen zaie (ikus azken atala) |

## Tratatzen diren datuak eta babes-maila

| Datu-mota | Adibideak | Oinarri juridikoa | Babes-maila |
| --- | --- | --- | --- |
| Pazienteen osasuna | Historia klinikoa, diagnostikoak, proben emaitzak | Osasun-laguntza (DBEOren 9.2.h art.) | Oso altua: kategoria berezia |
| Pazienteen identifikazio-datuak | Izena, NANa, helbidea, telefonoa, osasun-txartela | Zerbitzuaren betearazpena | Altua |
| Langileen datuak | Kontratua, nomina, banku-kontua, baja medikoak | Lan-kontratua eta lege-betebeharra | Altua (baja medikoak osasun-datuak dira) |
| Sistemetarako sarbide-datuak | Erabiltzaileak, konexio-erregistroak, VPN ziurtagiriak | Interes legitimoa (segurtasuna) | Ertaina |
| Segurtasun-erregistroak | Suricataren alertak, honeypotaren erregistroak jatorriko IPekin | Interes legitimoa (segurtasuna) | Ertaina |

Osasun-datuak eskala handian tratatzen direnez, datuen babesari buruzko eraginaren ebaluazioa (DBEE) egin behar da tratamendu berriak martxan jarri aurretik.

## Segurtasun-neurriak

### Teknikoak

- pfSense suebakia, lehenetsitako ukapenarekin eta sare bereiziekin: DMZa ezin da barneko sareetara iritsi.
- Urruneko sarbidea OpenVPN bidez soilik, ziurtagiriekin eta AES-256-GCM zifratzearekin.
- Intrusioen detekzioa Suricatarekin eta OpenCanary honeypota DMZan.
- Osasun-datuen eta segurtasun-kopien zifratzea, geldirik daudenean.
- Pasahitz zifratuak (hash) aplikazioetan eta domeinuan, iraungitze-data eta gutxieneko konplexutasunarekin.
- Eguneroko kopiak, [kontingentzia-planaren](kontingentzia-plana.md) arabera.
- Historia klinikorako sarbideen erregistroa: nork ireki duen eta noiz.

### Antolakuntzakoak

- Datuak babesteko ordezkaria izendatuta eta kontrol-agintaritzari jakinarazita.
- Tratamendu-jardueren erregistroa (DBEOren 30. art.).
- Gutxieneko baimenak: langile bakoitzak bere lanerako behar dituen datuak soilik ikusten ditu.
- Urteko prestakuntza datuen babesean eta segurtasunean.
- Mahai garbiaren politika eta pantailaren blokeoa.

## Datuetara sarbidea duten barneko eta kanpoko langileak

| Nor | Zein datutara sartzen da | Neurriak |
| --- | --- | --- |
| Osasun-langileak | Beren pazienteen historia klinikoak | Erabiltzaile pertsonala, sarbideen erregistroa, sekretu profesionalerako betebeharra |
| Administrazioa eta giza baliabideak | Identifikazio-datuak eta langileen datuak | Bere arloko sarbidea soilik, konfidentzialtasun-akordioa |
| Sistema-administratzaileak | Zerbitzari guztietarako sarbide teknikoa | Administratzaile-kontu bereiziak, SSHa INFRA eta LAN sareetatik soilik, ekintzen erregistroa |
| Telelangileak | Bulegoan bezala, VPN bidez | Ziurtagiri pertsonala, berehala baliogabetua enpresa uztean |
| Kanpoko hornitzaileak (mantentze-lanak, kanpoko kopiak, laborategiak) | Beren zerbitzurako beharrezkoa soilik | Tratamendu-eragilearen kontratua (DBEOren 28. art.), aldi baterako eta zainpeko sarbidea |

## Non gordetzen diren datuak eta ekipoak

| Elementua | Kokapena | Babesa |
| --- | --- | --- |
| Zerbitzariak (domeinua, DNSa, datuak) | Egoitza nagusiko zerbitzari-gela, INFRA sarea (192.168.10.0/24) | Giltza edo txartel bidezko sarbidea, SAI, klimatizazioa |
| pfSense suebakia | Zerbitzari-gela | Sarbide mugatu bera |
| Web zerbitzaria eta honeypota | DMZ (192.168.20.0/24) | Suebakiak barneko sareetatik isolatuta |
| Segurtasun-kopiak | Barneko NAS zifratua eta urruneko egoitzako kopia (192.168.50.0/24) VPN bidez | Zifratuta; kanpoko kopiak egoitza nagusiko hondamendi baten aurrean babesten du |
| Lanpostuak | Kontsultak eta bulegoak, LAN sarea | Pantailaren blokeoa, daturik ez lokalean gordeta |
| Paperezko datuak | Giltzaz itxitako artxiboa | Baimendutako langileentzako sarbidea soilik |

Datuak ez dira Europako Esparru Ekonomikotik ateratzen. Hornitzaileren bat kanpoan balego, berme egoki bat beharko litzateke (kontratu-klausula tipoak).

## Interesdunen eskubideak eta segurtasun-arrakalak

- Pazienteek eta langileek sarbide-, zuzentze-, ezabatze-, aurka egiteko, mugatze- eta eramangarritasun-eskubideak erabil ditzakete, posta bidez edo aurrez aurre. Gehienez hilabete batean erantzuten da.
- Datu pertsonalen arrakala bat badago, datuak babesteko ordezkariak kontrol-agintaritzari jakinarazten dio 72 orduan. Eraginpekoentzat arrisku handia badago, haiei ere jakinarazten zaie.
- Arrakala bakoitza barne-erregistro batean idazten da, jakinarazi behar ez bada ere.

## Datuak Babesteko Euskal Agintaritza

BioHealth enpresa pribatua denez, bere kontrol-agintaritza AEPD (Datuak Babesteko Espainiako Agentzia) da. Datuak Babesteko Euskal Agintaritzak euskal zerbitzu publiko bati lotutako tratamenduetan soilik esku hartuko luke:

- **Datuak Babesteko Euskal Agintaritza** (Autoridad Vasca de Protección de Datos), 16/2023 Legeak arautua: euskal administrazio publikoak gainbegiratzen ditu, baita zerbitzu publikoak ematen dituzten erakunde pribatuak ere. BioHealth-ek Osakidetzaren pazienteak itunpean artatuko balitu, tratamendu horiek haren eskumenekoak lirateke.
- **Datuak Babesteko Espainiako Agentzia (AEPD)**: enpresa pribatu baten gainerako tratamenduak gainbegiratzen ditu, hala nola osasun-jarduera pribatua edo langileen datuak.

### Agintaritzari jakinarazten zaion informazioa

- Datuak babesteko ordezkariaren harremanetarako datuak.
- Segurtasun-arrakalen jakinarazpena 72 orduan: arrakalaren izaera, eraginpeko datuak eta pertsonak, ondorioak eta hartutako neurriak.
- Aldez aurreko kontsulta, DBEE batek murriztu ezin den arrisku handia erakusten badu.
- Tratamendu-jardueren erregistroa, agintaritzak eskatzen badu.

## Iturriak

- [AEPD: Datuak Babesteko Euskal Agintaritzaren eskumenak](https://www.aepd.es/preguntas-frecuentes/13-reclamaciones-ante-aepd-y-ante-otros-organismos-competentes/FAQ-1306-cuales-son-las-competencias-de-la-agencia-vasca-de-proteccion-de-datos)
- [16/2023 Legea, abenduaren 21ekoa, Datuak Babesteko Euskal Agintaritzarena (BOE-A-2024-900)](https://boe.es/buscar/act.php?id=BOE-A-2024-900)
