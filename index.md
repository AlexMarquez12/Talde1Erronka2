# BioHealth · 2. Erronka — Dokumentazio teknikoa

**1. taldea** · BioHealth osasun-enpresaren azpiegitura informatikoa.

> Dokumentazio hau GitHub-en kudeatzen da (`main` + `develop` adarrak) eta GitHub Pages bidez argitaratzen da.

## Azpiegituraren laburpena

| Makina | IP | Rola |
|---|---|---|
| **db01** (UbuntuServerErronka) | 192.168.10.3 | MariaDB 10.3 + MongoDB (datu-baseak) |
| **intranet** (UbuntuServer2Erronka) | 192.168.10.4 | Apache2 + WordPress intraneta + GLPI |
| **www-dmz** (Web_DMZ) | 192.168.20.10 | Web publikoa (DMZ), DNS (bind9), SFTP |
| **DC01** | 192.168.10.100 | Windows Server: Active Directory / DNS |
| **fw01** (pfSense) | 192.168.10.254 · 192.168.20.254 | Suebakia, CA, sareen arteko bideratzea |
| Bezeroak | 192.168.10.x · 192.168.20.x | Windows bezeroak (LAN eta DMZ) |

```
              Internet
                  │
            ┌─────┴─────┐
            │ fw01      │  pfSense (suebakia + CA-pfsense)
            └──┬─────┬──┘
     LAN 10.0/24  │     │  DMZ 20.0/24
   ┌──────────────┘     └──────────────┐
   │ db01 .3   intranet .4   DC01 .100 │   www-dmz .20.10
   │ bezeroak                          │   BezeroDMZ
```

## Ikasgaiak

| Ikasgaia | Edukia |
|---|---|
| [01 · DBKSA](01_DBKSA/) | MariaDB eta MongoDB: egitura, rolak, ikuspegiak, funtzioak, prozedurak, triggerrak |
| [02 · WAE / IAW](02_WAE_IAW/) | WordPress intraneta, login sistemak, iruzkinak, babeskopiak, datu-fluxua |
| [03 · SZERI](03_SZERI/) | Apache ostalari birtualak eta HTTPS, DNS (bind9), SFTP giltzapetua |
| [04 · SEG](04_SEG/) | Taldekideek osatzeko |
| [05 · SEA](05_SEA/) | Taldekideek osatzeko |
| [06 · SB](06_SB/) | Taldekideek osatzeko |
| [07 · HW](07_HW/) | Taldekideek osatzeko |
| [08 · JASAN](08_JASAN/) | Taldekideek osatzeko |
| [10 · HACK](10_HACK/) | Taldekideek osatzeko |
