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
