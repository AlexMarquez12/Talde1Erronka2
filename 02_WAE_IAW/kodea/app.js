/*
 * BioHealth Intraneta - bezero aldeko logika (Javascript hutsa + fetch)
 *
 * Bi lan nagusi:
 *   1) PHP-ri (php/api.php) datuak eskatu edo bidali fetch() bidez (AJAX).
 *   2) Web-orriari edukia gehitu, aldatu edo kendu (DOM-a).
 *
 * Ez da liburutegirik erabiltzen (ez jQuery, ez besterik): nabigatzailearen
 * funtzio natiboak bakarrik (fetch, document.createElement, textContent...).
 *
 * Datuak POST bidez bidaltzean, JSON bezala enpaketatu eta 'param' izenarekin bidaltzen dira.
 */

var API = "./php/api.php";

// ---------------------------------------------------------------------------
// Orria kargatzean: ebentuak lotu eta saioa egiaztatu
// ---------------------------------------------------------------------------
document.addEventListener("DOMContentLoaded", function () {
    document.getElementById('idLoginForm').addEventListener('submit', login);
    document.getElementById('btnLogout').addEventListener('click', logout);
    document.getElementById('btnGehitu').addEventListener('click', iruzkinaGehitu);
    document.getElementById('btnEzabatu').addEventListener('click', function () {
        iruzkinaEzabatu(document.getElementById('inIdEzabatu').value);
    });
    document.getElementById('btnFreskatu').addEventListener('click', getSentsoreak);
    document.getElementById('btnKontrastea').addEventListener('click', kontrasteaAldatu);

    // Menuko estekak (#hasiera, #iruzkinak...) -> ikuspegia aldatu
    window.addEventListener('hashchange', ikuspegiaErakutsi);

    // Kontraste handia aurretik aktibatuta bazegoen
    try {
        if (localStorage.getItem('bhKontrastea') === '1') { document.body.classList.add('high-contrast'); }
    } catch (e) { /* localStorage ez dago eskuragarri */ }

    getSaioa();
});

// ---------------------------------------------------------------------------
// AJAX: fetch() bidezko eskaera bakarra API osorako
// ---------------------------------------------------------------------------
// ekintza  : api.php-ko ekintza (login, iruzkinak...)
// paramData: bidali beharreko datuak (objektua) -> POST, 'param' eremuan JSON gisa
// post     : true bada POST egiten da, daturik gabe ere (adib. logout)
function api(ekintza, paramData, post) {
    var aukerak = {
        method: 'GET',
        credentials: 'same-origin',                 // saioaren cookiea bidali
        headers: { 'Accept': 'application/json' }
    };
    if (paramData || post) {
        aukerak.method = 'POST';
        // $.ajax-ek bezala: formulario-datu gisa (application/x-www-form-urlencoded)
        aukerak.body = new URLSearchParams(paramData ? { param: JSON.stringify(paramData) } : {});
    }

    return fetch(API + "?ekintza=" + ekintza, aukerak).then(function (erantzuna) {
        return erantzuna.json()
            .catch(function () { return null; })    // JSON ez bada
            .then(function (json) {
                if (!erantzuna.ok) {                // 401, 405, 500...
                    var errorea = new Error(json && json.msg ? json.msg : 'HTTP ' + erantzuna.status);
                    errorea.status = erantzuna.status;
                    errorea.statusText = erantzuna.statusText;
                    errorea.json = json;
                    throw errorea;
                }
                return json;
            });
    });
}

// ---------------------------------------------------------------------------
// Laguntzaileak
// ---------------------------------------------------------------------------
var erabiltzailea = null;   // saioa hasita duen erabiltzailea (null = saiorik ez)

// Mezu bat erakutsi orriaren goian (arrakasta = berdea, errorea = gorria)
function mezua(testua, errorea) {
    var div = document.getElementById('idMezua');
    div.textContent = testua;
    div.className = 'bh-mezua ' + (errorea ? 'bh-mezua-errorea' : 'bh-mezua-ondo');
    div.hidden = false;
    clearTimeout(mezua.t);
    mezua.t = setTimeout(function () { div.hidden = true; }, 5000);
}

// AJAX errore orokorra: PHP-k bidalitako msg erakutsi, edo HTTP kodea
function ajaxErrorea(errorea) {
    if (errorea.status === 401 && erabiltzailea) {
        // Saioa iraungi da: login orrira itzuli
        erabiltzailea = null;
        ikuspegiaErakutsi();
    }
    var msg = (errorea.json && errorea.json.msg) ? errorea.json.msg
        : (errorea.status ? "AJAX errorea: " + errorea.status + " " + errorea.statusText
                          : "AJAX errorea: " + errorea.message);
    mezua(msg, true);
}

// Erantzunaren msg-a arrakasta den ala ez
function ondo(response) {
    return response && typeof response.msg === 'string' &&
        (response.msg === 'success' || response.msg.indexOf('Success') === 0);
}

// Elementu bat sortu testuarekin (textContent: HTML-a ez da interpretatzen -> XSS-aren aurka)
function sortu(etiketa, testua, klasea) {
    var el = document.createElement(etiketa);
    if (testua !== undefined && testua !== null) { el.textContent = testua; }
    if (klasea) { el.className = klasea; }
    return el;
}

// Taula huts bat sortu goiburuekin; tbody itzultzen du
function taulaSortu(goiburuak) {
    var taula = sortu('table', null, 'bh-table');
    var thead = document.createElement('thead');
    var tr = document.createElement('tr');
    goiburuak.forEach(function (g) { tr.appendChild(sortu('th', g)); });
    thead.appendChild(tr);
    taula.appendChild(thead);
    taula.appendChild(document.createElement('tbody'));
    return taula;
}

// Testu bera hainbat elementutan jarri
function testuaJarri(idak, testua) {
    idak.forEach(function (id) {
        var el = document.getElementById(id);
        if (el) { el.textContent = testua; }
    });
}

// ---------------------------------------------------------------------------
// Ikuspegiak (orri bakarreko aplikazioa: Login / Hasiera / Iruzkinak / Sentsoreak)
// ---------------------------------------------------------------------------
function ikuspegiaErakutsi() {
    var ikuspegiak = ['Login', 'Hasiera', 'Iruzkinak', 'Sentsoreak'];
    var hash = (location.hash || '#hasiera').substring(1);
    var aukera;

    if (!erabiltzailea) {
        aukera = 'Login';                                    // saiorik gabe: login bakarrik
    } else {
        aukera = { hasiera: 'Hasiera', iruzkinak: 'Iruzkinak', sentsoreak: 'Sentsoreak' }[hash] || 'Hasiera';
    }

    ikuspegiak.forEach(function (i) {
        document.getElementById('ikuspegia' + i).hidden = (i !== aukera);
    });
    document.getElementById('idMenu').hidden = !erabiltzailea;

    // Menuan uneko orria nabarmendu
    document.querySelectorAll('#idMenu a[data-ikuspegia]').forEach(function (a) {
        a.classList.toggle('aktiboa', a.dataset.ikuspegia.toLowerCase() === aukera.toLowerCase());
    });

    // Ikuspegi bakoitzak behar dituen datuak kargatu
    if (aukera === 'Hasiera') { getIruzkinak(); getSentsoreak(); }
    if (aukera === 'Iruzkinak') { getIruzkinak(); }
    if (aukera === 'Sentsoreak') { getSentsoreak(); }
    if (aukera === 'Login') { document.getElementById('inErabiltzailea').focus(); }
}

// ---------------------------------------------------------------------------
// SAIOA
// ---------------------------------------------------------------------------

// Orria kargatzean: saioa irekita al dago?
function getSaioa() {
    api('saioa')
        .then(function (response) {
            erabiltzailea = (response.data && response.data.erabiltzailea) ? response.data.erabiltzailea : null;
            testuaJarri(['idErabiltzailea'], erabiltzailea || '');
            ikuspegiaErakutsi();
        })
        .catch(ajaxErrorea);
}

// Login formularioa bidali
function login(event) {
    event.preventDefault();

    // Erabiltzaileak sartutako datuak irakurri
    var erab = document.getElementById('inErabiltzailea').value.trim();
    var pasa = document.getElementById('inPasahitza').value;
    if (erab === '' || pasa === '') { mezua('Bete erabiltzailea eta pasahitza.', true); return; }

    // JSON bezala enpaketatu
    var paramData = { 'erabiltzailea': erab, 'pasahitza': pasa };

    var botoia = document.getElementById('btnLogin');
    botoia.disabled = true;
    api('login', paramData)
        .then(function (response) {
            erabiltzailea = response.data.erabiltzailea;
            testuaJarri(['idErabiltzailea'], erabiltzailea);
            document.getElementById('inPasahitza').value = '';
            mezua('Ongi etorri, ' + erabiltzailea + '! (' + response.data.metodoa + ')', false);
            // Logeatzean hasiera orrira (hash-a aldatzean hashchange-k erakusten du)
            if (location.hash === '#hasiera') { ikuspegiaErakutsi(); } else { location.hash = '#hasiera'; }
        })
        .catch(function (errorea) {
            document.getElementById('inPasahitza').value = '';
            ajaxErrorea(errorea);
        })
        .finally(function () { botoia.disabled = false; });
}

// Saioa itxi
function logout() {
    api('logout', null, true)
        .then(function (response) {
            erabiltzailea = null;
            mezua(response.msg, false);
            if (location.hash) { history.replaceState(null, '', location.pathname); }
            ikuspegiaErakutsi();
        })
        .catch(ajaxErrorea);
}

// ---------------------------------------------------------------------------
// IRUZKINAK
// ---------------------------------------------------------------------------

// Iruzkin guztiak eskatu eta taulan txertatu
function getIruzkinak() {
    api('iruzkinak')
        .then(function (response) {
            var d = response.data;
            testuaJarri(['idKopurua', 'idKopuruaHasiera'], d.nireKopurua);

            var edukiontzia = document.getElementById('idContainerIruzkinak');
            if (d.iruzkinak.length === 0) {
                edukiontzia.replaceChildren(sortu('p', 'Oraindik ez dago iruzkinik.'));
                return;
            }

            // Taula sortu. textContent erabiltzen da: HTML-a ez da interpretatzen (XSS-aren aurka)
            var taula = taulaSortu(['ID', 'Erabiltzailea', 'Mezua', 'Data', 'Kudeaketa']);
            var tbody = taula.querySelector('tbody');

            d.iruzkinak.forEach(function (i) {
                var btn = sortu('button', 'Ezabatu', 'bh-btn bh-btn-danger bh-btn-txikia');
                btn.type = 'button';
                btn.addEventListener('click', function () { iruzkinaEzabatu(i.id); });

                var tr = document.createElement('tr');
                tr.appendChild(sortu('td', i.id));
                tr.appendChild(sortu('td', i.erabiltzailea));
                tr.appendChild(sortu('td', i.mezua, 'bh-mezua-gelaxka'));
                tr.appendChild(sortu('td', i.data));
                var tdBtn = document.createElement('td');
                tdBtn.appendChild(btn);
                tr.appendChild(tdBtn);
                tbody.appendChild(tr);
            });

            edukiontzia.replaceChildren(taula);
        })
        .catch(ajaxErrorea);
}

// Iruzkin berria bidali
function iruzkinaGehitu() {
    var testua = document.getElementById('inMezua').value.trim();
    if (testua === '') { mezua('Idatzi iruzkin bat lehenengo.', true); return; }

    var paramData = { 'mezua': testua };

    api('iruzkinaGehitu', paramData)
        .then(function (response) {
            mezua(response.msg, !ondo(response));
            if (ondo(response)) { document.getElementById('inMezua').value = ''; }
            getIruzkinak();                                   // zerrenda berriz kargatu
        })
        .catch(ajaxErrorea);
}

// Iruzkina ezabatu (taulako botoitik edo ID-a idatzita)
function iruzkinaEzabatu(id) {
    id = parseInt(id, 10);
    if (!id || id < 1) { mezua('Idatzi ID zuzen bat.', true); return; }
    if (!confirm('Ziur zaude ' + id + ' IDa duen iruzkina ezabatu nahi duzula?')) { return; }

    var paramData = { 'id': id };

    api('iruzkinaEzabatu', paramData)
        .then(function (response) {
            mezua(response.msg, !ondo(response));
            document.getElementById('inIdEzabatu').value = '';
            getIruzkinak();                                   // zerrenda berriz kargatu
        })
        .catch(ajaxErrorea);
}

// ---------------------------------------------------------------------------
// SENTSOREAK (MongoDB)
// ---------------------------------------------------------------------------
function zenb(x, hamartarrak) {
    return (x === null || x === undefined) ? '-' : Number(x).toFixed(hamartarrak);
}

function getSentsoreak() {
    api('sentsoreak')
        .then(function (response) {
            var b = response.data.batezbestekoa;
            var laburpena = '🌡️ ' + zenb(b.tenperatura, 2) + ' °C  |  💧 ' + zenb(b.hezetasuna, 2) +
                ' %  |  🔊 ' + zenb(b.zarata, 1) + ' dB  |  🌊 ' + zenb(b.ura, 0) + ' %';

            document.getElementById('idBatezbestekoa').replaceChildren(
                sortu('strong', 'Eguneko batez bestekoa (' + b.eguna + '): '),
                document.createTextNode(laburpena)
            );
            testuaJarri(['idLaburpenaHasiera'], laburpena);

            var taula = taulaSortu(['Data', 'Tenperatura (°C)', 'Hezetasuna (%)',
                'Zarata (dB)', 'Ur-maila', 'Egoera']);
            var tbody = taula.querySelector('tbody');

            response.data.irakurketak.forEach(function (r) {
                var tr = document.createElement('tr');
                tr.classList.toggle('bh-alerta', !!r.alerta);
                tr.appendChild(sortu('td', r.data));
                tr.appendChild(sortu('td', zenb(r.tenperatura, 2) + ' °C'));
                tr.appendChild(sortu('td', zenb(r.hezetasuna, 2) + ' %'));
                tr.appendChild(sortu('td', zenb(r.zarata, 1) + ' dB'));
                tr.appendChild(sortu('td', zenb(r.ura, 0) + ' % (raw: ' + r.uraRaw + ')'));
                var tdEgoera = document.createElement('td');
                tdEgoera.appendChild(sortu('strong', r.alerta ? 'Alerta' : 'Normala'));
                tr.appendChild(tdEgoera);
                tbody.appendChild(tr);
            });

            document.getElementById('idContainerSentsoreak').replaceChildren(taula);
        })
        .catch(function (errorea) {
            document.getElementById('idContainerSentsoreak')
                .replaceChildren(sortu('p', 'Ezin izan dira sentsoreen datuak kargatu.'));
            ajaxErrorea(errorea);
        });
}

// ---------------------------------------------------------------------------
// Irisgarritasuna: kontraste handiko modua
// ---------------------------------------------------------------------------
function kontrasteaAldatu() {
    var aktibo = document.body.classList.toggle('high-contrast');
    try { localStorage.setItem('bhKontrastea', aktibo ? '1' : '0'); } catch (e) { /* ezer ez */ }
}
