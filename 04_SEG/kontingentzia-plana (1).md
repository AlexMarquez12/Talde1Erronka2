# Kontingentzia-plana: BioHealth

Plan honek zehazten du nola mantentzen dituen BioHealth-ek bere zerbitzu informatikoak gorabehera baten aurrean, eta nola berreskuratzen dituen. Helburua da sistema kritikoetan zerbitzua 4 ordu baino lehen berreskuratzea.

## Aurkibidea

1. [Enpresaren deskribapena eta irismena](#enpresaren-deskribapena-eta-irismena)
2. [Arrisku-kasuak](#arrisku-kasuak)
3. [Segurtasun-kopiak eta berreskurapena](#segurtasun-kopiak-eta-berreskurapena)
4. [Arduradunak eta komunikazioa](#arduradunak-eta-komunikazioa)
5. [Planaren probak eta mantentzea](#planaren-probak-eta-mantentzea)

Lotutako dokumentuak: [pfSense-ren segurtasun-dokumentazioa](segurtasun-dokumentazioa-pfsense.md) eta [Datuak babesteko plana](datuak-babesteko-plana.md).

## Enpresaren deskribapena eta irismena

BioHealth osasun-sektoreko enpresa pribatu bat da, VPN bidez lotutako bi egoitza dituena. Pazienteen eta langileen datuak tratatzen ditu; beraz, informazioaren erabilgarritasuna eta konfidentzialtasuna kritikoak dira.

### Planean sartutako azpiegitura

| Gunea | Sarea | Elementuak |
| --- | --- | --- |
| Perimetroa | WAN 192.168.71.6 | pfSense BioHealthFW suebakia, Suricata, OpenVPN |
| INFRA | 192.168.10.0/24 | Domeinu- eta DNS zerbitzaria (192.168.10.100) |
| DMZ | 192.168.20.0/24 | Web zerbitzaria (192.168.20.10), honeypota (192.168.20.150) |
| LAN | Erabiltzaileen sarea | Langileen lanpostuak |
| Urruneko egoitza | 192.168.50.0/24 | Bigarren egoitzaren sarea, gunez guneko VPN bidez lotua |
| Urruneko sarbidea | 10.10.0.0/24 | OpenVPN bidezko telelangileak |

### Berreskuratze-helburuak

- **RTO** (zerbitzurik gabeko gehieneko denbora): 4 ordu suebakiarentzat, domeinuarentzat eta DNSarentzat; 24 ordu gainerakoentzat.
- **RPO** (datu-galera onargarri handiena): 24 ordu, eguneko kopiaren maiztasuna.

## Arrisku-kasuak

Arrisku larrienak ransomwarea eta suebakiaren erorketa dira, enpresa osoa gelditzen baitute. Kasu bakoitzak prebentzio-neurriak eta erantzun-prozedura bat ditu.

| Arriskua | Probabilitatea | Eragina | Prebentzioa | Erantzuna |
| --- | --- | --- | --- | --- |
| Ransomwarea LANean | Ertaina | Oso altua | Lehenetsitako ukapena duen suebakia, Suricata, lineaz kanpoko kopiak, prestakuntza | Ekipoa isolatu, LAN interfazea pfSense-n moztu, kopia garbi batetik leheneratu |
| Suebakiaren erorketa edo akatsa | Baxua | Oso altua | pfSense-ren `config.xml` fitxategiaren kopia aldaketa bakoitzaren ondoren | pfSense berriro instalatu eta `config.xml` leheneratu (helburua: 4 h) |
| Internetetik DMZra intrusioa | Ertaina | Altua | Barneko sareetatik isolatutako DMZa, honeypota, Suricata | Alertak aztertu, zerbitzaria isolatu, OpenCanary-ren erregistroak berrikusi |
| VPN kredentzialen lapurreta | Ertaina | Altua | Erabiltzaile bakoitzeko ziurtagiriak, AES-256-GCM | Ziurtagiria pfSense-n baliogabetu eta berri bat eman |
| Domeinu- eta DNS zerbitzariaren erorketa | Baxua | Altua | Zerbitzariaren eguneko kopiak | pfSense-ren DNSa ordezko gisa erabili eta zerbitzaria leheneratu |
| Urruneko egoitzarekiko loturaren etena | Ertaina | Ertaina | Tunela Status > OpenVPN atalean zaindu | OpenVPN zerbitzua berrabiarazi; egoitza bakoitzak lokalean lan egiten du lotura itzuli arte |
| Argindarraren hutsegitea | Ertaina | Altua | SAI suebakian eta zerbitzarietan | Itzaltze ordenatua; abiarazte-ordena: suebakia, domeinua, gainerakoak |
| Giza akatsa edo datuen ezabaketa | Altua | Ertaina | Erabiltzaile bakoitzeko gutxieneko baimenak | Fitxategia aurreko eguneko kopiatik leheneratu |
| Barneko langileen bidezko datu-ihesa | Baxua | Oso altua | Konfidentzialtasun-akordioak, sarbideen erregistroa | Ikertu eta arrakala 72 orduan jakinarazi, datu pertsonalei eragiten badie |

## Segurtasun-kopiak eta berreskurapena

Kopiek 3-2-1 araua jarraitzen dute: hiru kopia, bi euskarri desberdinetan, eta bat egoitzatik kanpo.

| Zer kopiatzen da | Maiztasuna | Non | Atxikipena |
| --- | --- | --- | --- |
| pfSense-ren `config.xml` | Aldaketa bakoitzaren ondoren eta astero | INFRAko zerbitzaria eta kanpoko kopia | 10 bertsio |
| Domeinu- eta DNS zerbitzaria | Egunero (inkrementala), astero (osoa) | Barneko NASa eta urruneko egoitza VPN bidez | 30 egun |
| Pazienteen eta langileen datuak | Egunero | Barneko NAS zifratua eta kanpoko kopia zifratua | [Datuak babesteko planaren](datuak-babesteko-plana.md) arabera |
| Web zerbitzaria | Astero | Barneko NASa | 4 aste |

### Berreskuratze-ordena

1. pfSense suebakia: hura gabe ez dago sarerik ezta VPNrik ere.
2. Domeinu- eta DNS zerbitzaria: hura gabe ez dago saio-hasierarik ezta izen-ebazpenik ere.
3. Pazienteen datuak eta osasun-aplikazioak.
4. Gunez guneko VPNa eta urruneko sarbidea.
5. Web zerbitzaria, Suricata eta honeypota.

### Suebakia leheneratzea

1. pfSense instalatu ordezko ekipoan, interfaze berberekin.
2. Diagnostics > Backup & Restore atalean, azken `config.xml` kargatu.
3. Egiaztatu interfaze bakoitzeko arauak eta OpenVPN tunelak [pfSense-ren dokumentazioan](segurtasun-dokumentazioa-pfsense.md) bezala daudela.

## Arduradunak eta komunikazioa

| Rola | Ardura |
| --- | --- |
| Segurtasun-arduraduna | Plana aktibatzen du, lehenik zer leheneratu erabakitzen du eta gorabehera dokumentatzen du |
| Sistema-administratzailea | Berreskurapen teknikoa egiten du |
| Datuak babesteko ordezkaria | Datu pertsonalen arrakalarik dagoen ebaluatzen du eta agintaritzari 72 orduan jakinarazten dio |
| Zuzendaritza | Gorabehera pazienteei, bezeroei eta langileei jakinarazten die, beharrezkoa bada |

## Planaren probak eta mantentzea

- Kopia baten leheneratze-simulakroa hiruhilean behin.
- `config.xml` fitxategiaren leheneratze-proba makina birtual batean sei hilean behin.
- Plana urtean behin berrikusi, baita gorabehera bakoitzaren edo sarean aldaketa garrantzitsu bat egin ondoren ere.
