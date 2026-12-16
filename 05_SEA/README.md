# 05 · SEA — Sistema eragileak (Windows Server)

[⬅ Hasierara itzuli](../)

## 1. Sarrera eta helburuak

Atal honetan BioHealth-en Windows Server zerbitzariak nola administratzen ditugun azaltzen da:

- **IE4 · Urruneko administrazioa:** zerbitzariak beste ekipo batetik kudeatu, zerbitzarian saioa hasi gabe.
- **IE7 · AD scriptak:** Active Directory PowerShell bidez kudeatu (sortu, kontsultatu eta erroreak kontrolatu).

| Ekipoa | IPa | Zer da |
|---|---|---|
| zerbitzariprintzipala | 192.168.10.100 | Domeinuko kontrolatzailea (`biohealth.local`) |
| Bezeroa_Erronka | 192.168.10.50 | Windows 11 bezeroa, administratzailearen postua |

## 2. Egindako lana

### 2.1 IE4 · Urruneko administrazioa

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

### 2.2 IE7 · Active Directory scriptak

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
| PS Remoting bezerotik DCra eta DNS zerbitzua berrabiarazi | Ondo, `Running` |
| RSAT (`dsa.msc`) bezeroan | Domeinua eta `Bekadunak` OUa ikusten dira |
| SSH bezerotik DCra (`hostname`, `Get-Service`) | `zerbitzariprintzipala`, zerbitzuak `Running` |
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

### Hobekuntzak

- Zerbitzaria eguneratu, eta OpenSSH Windows-en bertsio ofizialarekin instalatu.
- SSH sarbidea talde batera mugatu (`AllowGroups`) eta pasahitzaren ordez gakoak erabili.
- Scriptek CSV fitxategi bat irakurri, erabiltzaile asko batera sortzeko.

[⬅ Hasierara itzuli](../)
