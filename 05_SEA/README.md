# 05 · SEA — Sistema eragileak (Windows Server)

[⬅ Hasierara itzuli](../)

## 1. Sarrera eta helburuak

Atal honetan BioHealth-en Windows Server zerbitzarien lana azaltzen da:

- **IE1 · Direktorio-zerbitzua:** BioHealth eta OsasunLab domeinuen arteko konfiantza, eta OsasunLab-eko erabiltzaileek BioHealth-en DFSa erabiltzea.
- **IE4 · Urruneko administrazioa:** zerbitzariak beste ekipo batetik kudeatu, zerbitzarian saioa hasi gabe.
- **IE7 · AD scriptak:** Active Directory PowerShell bidez kudeatu (sortu, kontsultatu eta erroreak kontrolatu).

| Ekipoa | Domeinua | IPa | Zer da |
|---|---|---|---|
| zerbitzariprintzipala | `biohealth.local` | 192.168.10.100 | BioHealth-en DCa (IsardVDI) |
| BIOHEALTH2 | `biohealth.local` | 192.168.10.6 | Fitxategi-zerbitzaria (DFSko `Gidak`) |
| Bezeroa_Erronka | `biohealth.local` | 192.168.10.50 | Windows 11 bezeroa, administratzailearen postua |
| OSASUNLABSERVER | `osasunlab.local` | 192.168.50.100 | OsasunLab-en DCa (Proxmox) |
| OSASUNLAB-BEZ1 | `osasunlab.local` | DHCP | OsasunLab-en Windows 11 bezeroa (Proxmox) |

## 2. Egindako lana

### 2.1 IE1 · Konfiantza eta DFS

**Egoera:** BioHealth-ek OsasunLab laborategia erosi du. Enpresa bakoitzak bere domeinua mantentzen du: `biohealth.local` (IsardVDI) eta `osasunlab.local` (ikastetxeko Proxmox zerbitzarietan, ikus [06_SB](../06_SB/)). Bi egoitzak gunez guneko OpenVPN tunel batek lotzen ditu (ikus [04_SEG](../04_SEG/)).

**Zergatik baso-konfiantza bidirekzionala?** Bi enpresetako langileek elkarren baliabideak erabili behar dituzte, kontuak bikoiztu gabe eta OsasunLab-en domeinua migratu gabe. Kanpo-konfiantza domeinu bakarrerako da, eta ADMT bidez migratzeak lan asko eskatzen du. Autentikazioa **baso osoan** jarri dugu; selektiboa seguruagoa da, baina baimenak zerbitzariz zerbitzari eman behar dira.

**DFSa:** `\\biohealth.local\Mintegiak` izen-espazioa. Departamentu bakoitzak bere karpeta du, eta `Partekatua` denentzat da. `Gidak` karpeta beste zerbitzari batean dago (BIOHEALTH2), horregatik da biltegiratze banatua. Baimenak AGDLP ereduarekin: talde globala (departamentua) → domeinu lokaleko taldea (`DL_<karpeta>_RW`) → NTFS baimena. ABE aktibatuta dago: erabiltzaile bakoitzak baimena duen karpetak bakarrik ikusten ditu.

#### Aurrebaldintzak: tunela, DNSa eta ordua

1. **Tunelak AD-ren atakak pasatzen uzten ditu**, bi noranzkoetan: 53 (DNS), 88 (Kerberos), 389 (LDAP) eta 445 (SMB).

```powershell
53,88,389,445 | % { Test-NetConnection 192.168.50.100 -Port $_ } | Select RemotePort, TcpTestSucceeded
```

![Atakak BioHealth-etik](irudiak/ie1_01_portuak_biohealth.png)

![Atakak OsasunLab-etik](irudiak/ie1_02_portuak_osasunlab.png)

2. **DNSa:** DC bakoitzak jakin behar du non dagoen beste domeinua. Horretarako baldintzapeko birbidaltzaileak erabili ditugu:

```powershell
# OSASUNLABSERVER-en
Add-DnsServerConditionalForwarderZone -Name "biohealth.local" -MasterServers 192.168.10.100 -ReplicationScope Forest
# zerbitzariprintzipala-n (lehendik zegoen, IP berrira aldatuta)
Set-DnsServerConditionalForwarderZone -Name "osasunlab.local" -MasterServers 192.168.50.100
```

3. **Ordua:** Kerberos-ek gehienez 5 minutuko aldea onartzen du. `w32tm /stripchart`-ek 7,5 segundoko aldea ematen du.

![DNSa eta ordua OsasunLab-en](irudiak/ie1_03_dns_ordua_osasunlab.png)

![DNSa BioHealth-en](irudiak/ie1_04_dns_biohealth.png)

#### Konfiantza sortu

zerbitzariprintzipala › «Dominios y confianzas de Active Directory» › `biohealth.local` › Propiedades › Confianzas:

- Proba zaharreko konfiantza kendu dugu (OsasunLab zaharrarena zen, beste SID batekoa).
- «Nueva confianza»: `osasunlab.local` · Confianza de bosque · Bidireccional · Ambos dominios · Autenticación en todo el bosque · irteerakoa eta sarrerakoa berretsi.
- «Validar»: konfiantza baliozkotuta dago.

![Konfiantzak](irudiak/ie1_05_konfiantzak.png)

![Konfiantza baliozkotuta](irudiak/ie1_06_konfiantza_balidatuta.png)

#### OsasunLab-eko taldeari baimena eman

`Partekatua` karpetaren baimena `DL_Partekatua_RW` taldeak ematen du. Domeinu lokaleko taldeek beste basoko kideak onartzen dituzte, beraz OsasunLab-eko `GG_Laborategia` taldea sartu dugu (Agregar › Ubicaciones › `osasunlab.local`). AGDLP eredua bi basoen artean.

![DL_Partekatua_RW kideak](irudiak/ie1_07_dl_partekatua.png)

#### Probak

1. **OsasunLab-eko erabiltzailea:** OSASUNLAB-BEZ1 `osasunlab.local` domeinuan sartu dugu eta `laborategia1`-ekin hasi dugu saioa. Bere DCak (OSASUNLABSERVER) baliozkotu du.

![laborategia1 saioa](irudiak/ie1_08_laborategia1_saioa.png)

2. **Fitxategia BioHealth-en DFSan:** `\\biohealth.local\Mintegiak\Partekatua` karpetan `PRUEBA_LAB` fitxategia sortu du. Jabea `laborategia1@osasunlab.local` da, eta baimenak `Partekatua`-tik heredatzen dira (`DL_Partekatua_RW`: Modificar).

![Fitxategia Partekatua-n](irudiak/ie1_09_partekatua_fitxategia.png)

![Fitxategiaren jabea](irudiak/ie1_10_jabea.png)

3. **ABE:** `laborategia1`-ek ez ditu departamentuen karpetak ikusten, `Partekatua` bakarrik. `Gidak` agertzen da, DFS karpeta bat delako (beste zerbitzari batera doa) eta ABE-k ez dituelako helburuko zerbitzariaren baimenak begiratzen. Hala ere, ezin da sartu, `DL_Gidak_RW` taldean ez dagoelako.

![ABE laborategia1](irudiak/ie1_11_abe_laborategia1.png)

4. **Alderantziz:** BioHealth-eko `Erizaina1`-ek OsasunLab-eko PCan saioa hasi du, eta BioHealth-en DCak baliozkotu du (`ZERBITZARIPRINT` NetBIOS izena da, 15 karaktere gehienez). Konfiantzak bi noranzkoetan funtzionatzen du.

![Erizaina1 OsasunLab-en](irudiak/ie1_12_erizaina1_osasunlab.png)

### 2.2 IE4 · Urruneko administrazioa

**Zergatik urrunetik?** Zerbitzariak ez dira mahaigain gisa erabiltzen. Administratzaileak bere postutik egiten du lana: DCan ez da saioa hasten eta ez da nabigatzen, eta horrela seguruagoa da. Gainera, postu bakar batetik zerbitzari guztiak kudeatzen dira.

**Aukeratutako tresnak:**

| Mota | Tresna | Zergatik |
|---|---|---|
| Sistemarena (komandoak) | PowerShell Remoting | Windows-ekin dator, ez da ezer instalatu behar eta Kerberos bidez zifratuta doa |
| Sistemarena (grafikoa) | RSAT | AD-ko kontsolak bezeroan bertan, DCan sartu gabe |
| Instalatutakoa | OpenSSH Server | Estandarra eta zifratua; Linux-etik eta Windows-etik berdin erabiltzen da |

RDP ez dugu aukeratu: zerbitzarian saio grafiko osoa irekitzen du eta baliabide gehiago behar ditu.

#### PowerShell Remoting

Bezerotik DCra konektatu eta DNS zerbitzua berrabiarazi dugu:

```powershell
Enter-PSSession -ComputerName zerbitzariprintzipala.biohealth.local
Get-Service DNS
Restart-Service DNS
Get-Service DNS
Exit-PSSession
```

Prompt-ean `[zerbitzariprintzipala.biohealth.local]` agertzen da: komandoak DCan exekutatzen dira. Zerbitzua berrabiarazi ondoren `Running` dago.

![PowerShell Remoting](irudiak/ie4_01_ps_remoting.png)

#### RSAT

Bezeroan AD-ko kontsolak bakarrik instalatu ditugu (ez RSAT osoa, azkarragoa delako):

```powershell
Get-WindowsCapability -Online -Name Rsat.ActiveDirectory* | Add-WindowsCapability -Online
```

`dsa.msc` bezeroan irekita, domeinuko OUak ikusten dira, IE7ko scriptak sortutako `Bekadunak` barne.

![RSAT bezeroan](irudiak/ie4_02_rsat_dsa.png)

#### OpenSSH Server

`Add-WindowsCapability` bidez ez zen instalatzen (0x800f0950 errorea, ikus 4. atala). Horregatik Microsoft-en MSI ofiziala erabili dugu:

```powershell
[Net.ServicePointManager]::SecurityProtocol = "Tls12"
Invoke-WebRequest "https://github.com/PowerShell/Win32-OpenSSH/releases/download/10.4.0.0p1-Preview/OpenSSH-Win64-v10.4.0.0.msi" -OutFile C:\openssh.msi -UseBasicParsing
msiexec /i C:\openssh.msi
Start-Service sshd
Set-Service sshd -StartupType Automatic
```

Konfigurazioa:

- Zerbitzua **automatikoa**, zerbitzaria berrabiaraztean ere martxan egoteko.
- Suebakian **22/TCP** ataka irekita.
- Shell lehenetsia **PowerShell**, AD-ko komandoak zuzenean erabiltzeko:

```powershell
New-ItemProperty -Path "HKLM:\SOFTWARE\OpenSSH" -Name DefaultShell -Value "C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe" -PropertyType String -Force
```

![OpenSSH instalatuta](irudiak/ie4_03_openssh_instalazioa.png)

Bezerotik SSH bidez konektatu eta AD-ko zerbitzuak begiratu ditugu:

```
ssh -l administrador@biohealth.local 192.168.10.100
```

![SSH saioa](irudiak/ie4_04_openssh_saioa.png)

#### Windows → Linux proba

OsasunLab-eko bezerotik (Windows 11) klusterreko QDevice-ra (Ubuntu 20.04, 192.168.71.26) SSH bidez konektatu gara:

```
ssh administrador@192.168.71.26
hostname
uname -a
```

![Windows-etik Linux-era](irudiak/ie4_05_windows_linux.png)

`root`-ek ezin du pasahitzarekin sartu (`PermitRootLogin prohibit-password`): erabiltzaile arrunta erabili behar da, eta horrela seguruagoa da.

![root ukatuta](irudiak/ie4_06_root_ukatuta.png)

### 2.3 IE7 · Active Directory scriptak

**Logika:** BioHealth-ek bekadunak hartzen ditu urtero. Erabiltzaileak eskuz sortzea motela da eta akatsak egiteko erraza (OU okerra, taldea ahaztuta). Script batekin beti berdin egiten da, segundotan, eta hurrengo urtean berriro erabil daiteke.

Scriptak PowerShell ISE-n idatzi ditugu, zerbitzarian bertan datorrelako eta arazgailua duelako. Kodea: [kodea](kodea/).

#### `AD-Sortu.ps1`: OU, taldea eta erabiltzaileak sortu

```powershell
Import-Module ActiveDirectory
$oinarria = "OU=Departamentuak,DC=biohealth,DC=local"
try { New-ADOrganizationalUnit -Name "Bekadunak" -Path $oinarria -ErrorAction Stop } catch { Write-Warning "OU hori badago: $($_.Exception.Message)" }
New-ADGroup -Name "bekadunak" -GroupScope Global -Path "OU=Bekadunak,$oinarria"
$pass = Read-Host "Pasahitza" -AsSecureString
"bekadun1","bekadun2" | ForEach-Object {
  New-ADUser -Name $_ -SamAccountName $_ -Path "OU=Bekadunak,$oinarria" -AccountPassword $pass -Enabled $true
  Add-ADGroupMember -Identity "bekadunak" -Members $_
}
```

- `$oinarria`: OUaren bidea behin idatzi eta hainbat aldiz erabiltzeko.
- `Read-Host -AsSecureString`: pasahitza exekutatzean eskatzen da, ez dago scriptean idatzita.
- `"bekadun1","bekadun2" | ForEach-Object`: pipe-arekin, zerrendako izen bakoitza begiztara pasatzen da (`$_`).

Egiaztapena: `Get-ADGroupMember bekadunak` komandoak bi erabiltzaileak erakusten ditu.

![AD-Sortu emaitza](irudiak/ie7_01_ad_sortu.png)

#### `AD-Kontsultak.ps1`: kontsultak, iragazkiak eta pipe-ak

```powershell
Import-Module ActiveDirectory
Write-Host "1. Bekadunak OUko erabiltzaileak" -ForegroundColor Cyan
Get-ADUser -Filter * -SearchBase "OU=Bekadunak,OU=Departamentuak,DC=biohealth,DC=local" | Select-Object Name, Enabled | Out-Host
Write-Host "2. Desgaitutako kontuak" -ForegroundColor Cyan
Get-ADUser -Filter 'Enabled -eq $false' | Select-Object Name | Out-Host
Write-Host "3. bekadunak taldeko kideak" -ForegroundColor Cyan
Get-ADGroupMember bekadunak | Sort-Object Name | Select-Object Name | Out-Host
Write-Host "4. OUak" -ForegroundColor Cyan
Get-ADOrganizationalUnit -Filter * | Select-Object Name | Out-Host
Write-Host "5. Ekipoak" -ForegroundColor Cyan
Get-ADComputer -Filter * -Properties OperatingSystem | Select-Object Name, OperatingSystem | Out-Host
```

| Objektua | Komandoa | Iragazkia / pipe-a |
|---|---|---|
| Erabiltzaileak (OU batean) | `Get-ADUser` | `-SearchBase` |
| Erabiltzaileak (desgaituak) | `Get-ADUser` | `-Filter 'Enabled -eq $false'` |
| Taldea | `Get-ADGroupMember` | `Sort-Object` |
| OUak | `Get-ADOrganizationalUnit` | `-Filter *` |
| Ekipoak | `Get-ADComputer` | `-Properties OperatingSystem` |

`Select-Object`-ekin behar ditugun eremuak bakarrik ateratzen dira, eta `Write-Host`-ek kontsulta bakoitzari izenburua jartzen dio.

Emaitzan `Invitado` eta `krbtgt` desgaituta agertzen dira. Normala da: `Invitado` lehenetsita dago desgaituta, eta `krbtgt` Kerberos-en barne-kontua da, ez da saioa hasteko erabiltzen.

![Kontsultak 1 eta 2](irudiak/ie7_02_kontsultak_1.png)

![Kontsultak 3 eta 4](irudiak/ie7_03_kontsultak_2.png)

![Kontsulta 5](irudiak/ie7_04_kontsultak_3.png)

#### Arazketa eta erroreen kontrola

- **F9**: eten-puntua 7. lerroan (gorriz).
- **F5**: scripta 7. lerroan gelditzen da eta kontsola `[DBG]` moduan jartzen da.
- `$_` idatzita, une horretako balioa ikusten da: `bekadun1`.
- **F10**: lerroz lerro aurrera egiteko. **Maius + F5**: arazketa gelditzeko.

![Eten-puntua](irudiak/ie7_05_eten_puntua.png)

![DBG modua](irudiak/ie7_06_dbg.png)

Scripta bigarren aldiz exekutatzean, OUa eta taldea badaudenez, errore gorriak agertzen dira. Horregatik 3. lerroa `try/catch`-ekin babestu dugu. `-ErrorAction Stop` behar da: AD-ko erroreek ez dute scripta gelditzen, eta hori gabe `catch`-ek ez luke errorea harrapatuko. Orain errore gorriaren ordez abisu hori bat agertzen da eta scriptak jarraitzen du. 4. lerroa ez dago babestuta, eta bi kasuak batera ikusten dira.

![try/catch](irudiak/ie7_07_try_catch.png)

## 3. Egiaztapenak eta probak

| Proba | Emaitza |
|---|---|
| AD-ren atakak tunelean (53, 88, 389, 445), bi noranzkoetan | Denak `True` |
| DNSa domeinuen artean eta ordua | Ondo, 7,5 s-ko aldea |
| Baso-konfiantza bidirekzionala | Baliozkotuta |
| `laborategia1` (OsasunLab) BioHealth-en DFSan fitxategia sortu | Ondo, jabea `laborategia1@osasunlab.local` |
| `Erizaina1` (BioHealth) OsasunLab-eko PCan saioa hasi | Ondo |
| ABE | Departamentuen karpetak ezkutatuta |
| PS Remoting bezerotik DCra eta DNS zerbitzua berrabiarazi | Ondo, `Running` |
| RSAT (`dsa.msc`) bezeroan | Domeinua eta `Bekadunak` OUa ikusten dira |
| SSH bezerotik DCra (`hostname`, `Get-Service`) | `zerbitzariprintzipala`, zerbitzuak `Running` |
| SSH Windows-etik Linux-era | `servidor` (Ubuntu) |
| `AD-Sortu.ps1` | OUa, taldea eta 2 erabiltzaile sortuta |
| `AD-Kontsultak.ps1` | 5 kontsultak ondo |
| Arazketa (F9, `$_`, F10) eta `try/catch` | Ondo |

## 4. Ondorioak eta hobekuntzak

### Arazoak eta konponbideak

| Arazoa | Kausa | Konponbidea |
|---|---|---|
| OpenSSH ez zen instalatzen (0x800f0950) | Windows Server 2019 eguneratu gabe dago eta Windows Update-tik ezin da gaitasun hori deskargatu | Microsoft-en MSI ofiziala |
| Bezeroak ez zuen sarerik | IP finkoa beste sare batekoa zen (192.168.71.x) | 192.168.10.50, atebidea 192.168.10.254 eta DNS 192.168.10.100 |
| `Enter-PSSession`: «No puede encontrarse el equipo» | Ekipoaren izena gaizki idatzita | Izen osoa ondo idatzi (`zerbitzariprintzipala.biohealth.local`) |
| DCak ez zuen konexiorik onartzen | pfSense itzalita zegoen eta, atebiderik gabe, Windows-ek sarea «Red no identificada / Pública» gisa hartu zuen | `Restart-Service NlaSvc -Force` → `DomainAuthenticated` |
| BIOHEALTH2-k ez zuen domeinua aurkitzen | DNSa DCaren IP zaharra zen (192.168.10.1) | DNSa 192.168.10.100 |
| `osasunlab.local` ez zen ebazten | Birbidaltzailea OsasunLab zaharraren IPra zegoen | `Set-DnsServerConditionalForwarderZone` IP berriarekin |
| Konfiantza zaharra zerrendan | Proba zaharreko OsasunLab beste SID batekoa zen | Kendu («solo del dominio local») eta berria sortu |
| OSASUNLAB-BEZ1 ez zegoen domeinuan | Lantaldean (WORKGROUP) zegoen | `osasunlab.local` domeinuan sartu |

![DCa domeinuko profilean](irudiak/ie1_13_nla_domeinua.png)

### Hobekuntzak

- `Gidak` karpeta OsasunLab-eko erabiltzaileei ere ezkutatzeko, DFS karpetan ikusteko baimen esplizituak jarri (`dfsutil property sd grant ... protect`) BioHealth-eko talde global batekin.
- Linux → Windows proba: BioHealth-en LANean Linux bezero bat jarri eta DCra SSH bidez konektatu.
- Zerbitzaria eguneratu, eta OpenSSH Windows-en bertsio ofizialarekin instalatu.
- SSH sarbidea talde batera mugatu (`AllowGroups`) eta pasahitzaren ordez gakoak erabili.
- Scriptek CSV fitxategi bat irakurri, erabiltzaile asko batera sortzeko.

[⬅ Hasierara itzuli](../)
