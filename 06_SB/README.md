# 06 · SB — Proxmox klusterra (OsasunLab)

[⬅ Hasierara itzuli](../)

## 1. Sarrera eta helburuak

OsasunLab-en azpiegitura ikastetxeko bi zerbitzari fisikotan dago, Proxmox VE-rekin. Helburuak:

- OsasunLab-en makinak birtualizatu: pfSense, domeinuko kontrolatzailea eta bezeroa.
- Bi zerbitzariekin kluster bat osatu, zerbitzari bat erortzen bada zerbitzuek jarraitzeko (HA).
- Diskoen erredundantzia: erreplikazioa beste zerbitzarira eta babeskopiak.

Klusterra STY taldearekin partekatzen dugu: `proxmox1`-en haien makinak ere badaude.

| | proxmox1 | PROXMOX2 |
|---|---|---|
| IPa | 192.168.71.29 | 192.168.71.28 |
| Hardwarea | HP · Xeon E5-2630 · 47 GB RAM | Dell · 2 × Xeon Gold 6138 · 32 GB RAM |
| Diskoak | RAID hardwarea, 1,6 TB (Proxmox eta VMak) | 900 GB (Proxmox) + RAID 5 hardwarea, 1,6 TB (3 × 900 GB, PERC H730) |
| Bertsioa | Proxmox VE 8.4.0 | Proxmox VE 8.4.0 |

OsasunLab-en makinak:

| VM | Izena | Zer da | Sarea |
|---|---|---|---|
| 100 | pfSense-Osasunlab | Suebakia · WAN 192.168.71.25 · LAN 192.168.50.254 | `vmbr0` + `vmbr1` |
| 101 | OSASUNLABSERVER | DCa `osasunlab.local` (AD, DNS, DHCP) · 192.168.50.100 | `vmbr1` |
| 104 | OSASUNLAB-BEZ1 | Windows 11 bezeroa (DHCP) | `vmbr1` |

## 2. Egindako lana

Erabilitako komandoak eta konfigurazio-fitxategiak: [kodea](kodea/) (`zfs-ha-sortu.sh`, `zfs.conf`, `exports` eta `klusterra-ha.sh`).

### 2.1 Biltegiratzea: ZFS (`zfs-ha`)

**Logika:** Proxmox-en erreplikazioak ZFS behar du, eta biltegiak izen bera izan behar du bi nodoetan. Horregatik `zfs-ha` sortu dugu bi zerbitzarietan.

- **PROXMOX2:** RAID 5-aren gainean ZFS (Single Disk, konpresioa aktibatuta, ashift 12). RAID 5 irakaslearekin konfiguratu genuen eta mantendu egin dugu.

![ZFS PROXMOX2-n](irudiak/sb01_zfs_sortu.png)

- **proxmox1:** ez zuen disko librerik. LVM-thin bolumen bat sortu dugu (500 GB) eta haren gainean ZFS:

```
lvcreate -V 500G -T pve/data -n zfsha
zpool create -o ashift=12 zfs-ha /dev/pve/zfsha
zfs set compression=on zfs-ha
pvesm add zfspool zfs-ha --pool zfs-ha --content images,rootdir --sparse 1
```

- **ARC:** ZFS-k RAM asko erabiltzen du cache gisa. 2 GB-ra mugatu dugu, makinentzat RAM gehiago uzteko:

```
echo "options zfs zfs_arc_max=2147483648" > /etc/modprobe.d/zfs.conf
update-initramfs -u -k all
```

![ARC 2 GB](irudiak/sb02_arc.png)

### 2.2 Klusterra eta QDevice

- Izena: `sisa2-cl`. Corosync bi esteketan: **Link 0** kable zuzena `eno3` ↔ `eno3` (10.99.99.1 eta 10.99.99.2) eta **Link 1** ikasgelako sarea, ordezko gisa.
- **Zergatik kable zuzena?** Corosync-ek latentzia txikia behar du. Sare propio batean beste trafikoak ez du eragozten.
- **Zergatik QDevice?** Bi nodo bakarrik ditugu. Bat erortzean, besteak boto bakarra du (1/2), ez du quorumik eta ez du ezer abiarazten. QDevice-ak hirugarren botoa ematen du. Ez zegoen beste PC fisikorik, beraz IsardVDI-ko Ubuntu 20.04 bat erabili dugu (`servidor`, 192.168.71.26), `corosync-qnetd`-ekin.

![Klusterra sortu](irudiak/sb03_klusterra_sortu.png)

![Klusterraren nodoak](irudiak/sb04_klusterra_nodoak.png)

![QDevice](irudiak/sb05_qdevice.png)

Klusterra sortu (`proxmox1`), PROXMOX2 batu eta QDevice-a gehitu:

```
pvecm qdevice setup 192.168.71.26
pvecm status
```

Emaitza: 3 boto (bi nodoak eta QDevice-a), quorum 2.

![pvecm status](irudiak/sb06_pvecm_status.png)

QDevice-an `root`-ek ezin du pasahitzarekin SSH bidez sartu (`PermitRootLogin prohibit-password`). Nodoak gakoarekin konektatzen dira.

### 2.3 Babeskopiak (NFS)

- `backup-px2`: NFS biltegia, PROXMOX2-ko `/zfs-ha/backup` karpetan (RAID 5-aren gainean). Bi nodoek muntatzen dute.
- **Zergatik NFS?** Hasieran «Directory» motakoa sortu genuen, baina biltegi lokala da: `proxmox1`-ek, VMak dauden lekuak, ezin du bertan gorde. Gainera, PROXMOX2 klusterrera sartzean desagertu egin zen.
- PROXMOX2-ko `/etc/exports`:

```
/zfs-ha/backup 192.168.71.29(rw,sync,no_subtree_check,no_root_squash) 192.168.71.28(rw,sync,no_subtree_check,no_root_squash)
```

- Atxikipena: azken 3 kopiak (Keep Last 3).

![Atxikipena](irudiak/sb07_nfs_retention.png)

![Biltegiak](irudiak/sb08_biltegiak.png)

Proba: VM 100-en babeskopia, 16 GiB 85 segundotan, 1,24 GB-ko fitxategia.

![Babeskopia](irudiak/sb09_backup.png)

![Babeskopiaren fitxategia](irudiak/sb10_backup_fitxategia.png)

### 2.4 Diskoak `zfs-ha`-ra mugitu

- Hardware › Hard Disk › Disk Action › **Move disk** → `zfs-ha`.
- 104-ren EFI eta TPM diskoak ere bai:

```
qm disk move 104 efidisk0 zfs-ha --delete 1
qm disk move 104 tpmstate0 zfs-ha --delete 1
```

- ISOak kendu (`qm set <id> --ide2 none,media=cdrom`) eta disko zaharrak («Unused Disk») ezabatu. Beste nodoan ez dauden diskoek migrazioa eragozten dute.

![Move disk](irudiak/sb11_move_disk.png)

![zfs list](irudiak/sb12_zfs_list.png)

### 2.5 Erreplikazioa eta migrazio-sarea

- Datacenter › Options › Migration: `secure`, ikasgelako sarea (192.168.71.0/24). **Logika:** erreplikazioa eta migrazioak ikasgelako saretik doaz, eta corosync-en kablea libre geratzen da. Kable hori saturatzen bada, nodoek elkar galtzen dute.
- Replication: 100, 101 eta 104 → PROXMOX2, 5 minuturo (`*/5`). Lehen aldian disko osoa kopiatzen da; gero aldaketak bakarrik (7–20 segundo).

![Migrazio-sarea](irudiak/sb13_migrazio_sarea.png)

![Erreplikazioa](irudiak/sb14_erreplikazioa.png)

### 2.6 Migrazioa eta HA

**Migrazioa beroan:** HA aktibatu aurretik, 101 PROXMOX2-ra mugitu dugu itzali gabe.

- Lehen saiakeran errorea: `bridge 'vmbr1' does not exist`. PROXMOX2-n sarea sortuta zegoen, baina aplikatu gabe. «Apply Configuration» eginda konpondu da.
- Bigarren saiakera ondo. 9 minutu behar izan ditu: 4 GB RAM SSH bidez zifratuta ikasgelako saretik. Diskoa erreplikatuta zegoenez, 2 MB bakarrik kopiatu dira.

![Migrazioaren errorea](irudiak/sb15_migrazio_errorea.png)

![Migrazioa ondo](irudiak/sb16_migrazioa_ok.png)

**HA:** `osasunlab-ha` taldea, `proxmox1`-ek lehentasuna duela.

```
ha-manager groupadd osasunlab-ha --nodes "proxmox1:2,PROXMOX2:1"
ha-manager add vm:100 --group osasunlab-ha --max_restart 1 --max_relocate 1 --state started
ha-manager add vm:101 --group osasunlab-ha --max_restart 1 --max_relocate 1 --state started
```

**Zergatik 100 eta 101 bakarrik?** PROXMOX2-k 32 GB RAM ditu, eta zerbitzari baten makina guztiak ez dira bertan sartzen. Garrantzitsuenak pfSense eta DCa dira. Bezeroa (104) erreplikatuta dago, baina HA gabe.

![HA egoera](irudiak/sb17_ha.png)

`proxmox1` erortzen bada, PROXMOX2-k 100 eta 101 abiarazten ditu erreplikatutako diskoekin (gehienez 5 minutuko aldaketak gal daitezke).

## 3. Egiaztapenak eta probak

| Proba | Emaitza |
|---|---|
| `pvecm status` | 3 boto, Quorate, Qdevice |
| `zpool status` / `zfs list` | `zfs-ha` ONLINE, 100, 101 eta 104 bertan |
| VM 100-en babeskopia `backup-px2`-ra | TASK OK |
| `pvesr status` | 3 erreplikazioak OK |
| 101 beroan PROXMOX2-ra | Ondo (lehen saiakeran `vmbr1` falta zen) |
| `ha-manager status` | Quorum OK, vm:100 eta vm:101 `started` |

Nodo bat itzaltzeko proba ez dugu egin: `proxmox1` STY taldearekin partekatua dago, eta haien makinak ere itzaliko lirateke. Bi taldeekin batera egin behar da.

## 4. Ondorioak eta hobekuntzak

### Arazoak eta konponbideak

| Arazoa | Kausa | Konponbidea |
|---|---|---|
| PROXMOX2-ren weba ez zebilen | Sare-kablerik ez (`eno1`) | Kablea 1. atakan |
| `eno3` DOWN eta IPrik gabe | Proxmox-ek konfiguratutako txartelak bakarrik pizten ditu, eta Autostart desaktibatuta zegoen | IPa + Autostart + Apply Configuration |
| `zfs.conf` `=` gabe idatzita | Teklatu espainiarra (`=` Maius + 0 da) | Berriro idatzi eta `cat`-ekin egiaztatu |
| `backup-px2` desagertu zen klusterrera sartzean | Nodoak klusterraren konfigurazioa hartzen du; Directory biltegia lokala da | NFS biltegia |
| VMek `local-lvm`-en hondarrak zituzten (ISO, Unused Disk, EFI, TPM) | Move disk-ek disko nagusia bakarrik mugitzen du | `qm set` eta `qm disk move` |
| Migrazioa: `bridge 'vmbr1' does not exist` | PROXMOX2-n sarea sortuta, baina aplikatu gabe | Apply Configuration |

### Hobekuntzak

- **Switch-a:** VLANak (71 ikasgela, 50 OsasunLab, STY, 99 klusterra) eta `vmbr1` `eno2`-ren gainean. Orain `vmbr1` nodo bakoitzean barnekoa da: VM bat bakarrik pasatzen bada beste nodora, ez du pfSense ikusten.
- PROXMOX2-ri RAM gehiago, makina guztiak HA-n jartzeko.
- ZFS diskoen gainean zuzenean (Non-RAID), RAID hardwarearen ordez.
- Migraziorako sare dedikatua, azkarragoa izateko.
- QDevice-a Ubuntu 22.04 edo 24.04-ra eguneratu (20.04 euskarririk gabe dago).
- STY-ren makinak ere `zfs-ha`-ra eta haien HA taldea.

[⬅ Hasierara itzuli](../)
