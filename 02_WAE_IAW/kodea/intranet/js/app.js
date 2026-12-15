/*
 * BioHealth Intraneta - bezero aldeko logika (Javascript + jQuery $.ajax)
 *
 * Bi lan nagusi:
 *   1) PHP-ri (php/api.php) datuak eskatu edo bidali $.ajax bidez.
 *   2) Web-orriari edukia gehitu, aldatu edo kendu (DOM-a).
 *
 * Datuak POST bidez bidaltzean, JSON bezala enpaketatu eta 'param' izenarekin bidaltzen dira.
 */

// jQuery-ren "$" atajoa ziurtatu (WordPress-eko jQuery kopiak noConflict() egiten du)
var $ = window.jQuery;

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
function ajaxErrorea(xhr) {
    if (xhr.status === 401 && erabiltzailea) {
        // Saioa iraungi da: login orrira itzuli
        erabiltzailea = null;
        ikuspegiaErakutsi();
    }
    var msg = (xhr.responseJSON && xhr.responseJSON.msg) ? xhr.responseJSON.msg
        : "AJAX errorea: " + xhr.status + " " + xhr.statusText;
    mezua(msg, true);
}

// Erantzunaren msg-a arrakasta den ala ez
function ondo(response) {
    return response && typeof response.msg === 'string' &&
        (response.msg === 'success' || response.msg.indexOf('Success') === 0);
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
    $('#idMenu a[data-ikuspegia]').each(function () {
        $(this).toggleClass('aktiboa', $(this).data('ikuspegia').toLowerCase() === aukera.toLowerCase());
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
    $.ajax({
        url: API + "?ekintza=saioa",
        dataType: 'json',
        success: function (response) {
            erabiltzailea = (response.data && response.data.erabiltzailea) ? response.data.erabiltzailea : null;
            $('#idErabiltzailea').text(erabiltzailea || '');
            ikuspegiaErakutsi();
        },
        error: ajaxErrorea
    });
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

    $('#btnLogin').prop('disabled', true);
    $.ajax({
        url: API + "?ekintza=login",
        type: 'POST',
        dataType: 'json',
        data: { param: JSON.stringify(paramData) },
        success: function (response) {
            erabiltzailea = response.data.erabiltzailea;
            $('#idErabiltzailea').text(erabiltzailea);
            document.getElementById('inPasahitza').value = '';
            mezua('Ongi etorri, ' + erabiltzailea + '! (' + response.data.metodoa + ')', false);
            // Logeatzean hasiera orrira (hash-a aldatzean hashchange-k erakusten du)
            if (location.hash === '#hasiera') { ikuspegiaErakutsi(); } else { location.hash = '#hasiera'; }
        },
        error: function (xhr) {
            document.getElementById('inPasahitza').value = '';
            ajaxErrorea(xhr);
        },
        complete: function () { $('#btnLogin').prop('disabled', false); }
    });
}

// Saioa itxi
function logout() {
    $.ajax({
        url: API + "?ekintza=logout",
        type: 'POST',
        dataType: 'json',
        success: function (response) {
            erabiltzailea = null;
            mezua(response.msg, false);
            if (location.hash) { history.replaceState(null, '', location.pathname); }
            ikuspegiaErakutsi();
        },
        error: ajaxErrorea
    });
}

// ---------------------------------------------------------------------------
// IRUZKINAK
// ---------------------------------------------------------------------------

// Iruzkin guztiak eskatu eta taulan txertatu
function getIruzkinak() {
    $.ajax({
        url: API + "?ekintza=iruzkinak",
        dataType: 'json',
        success: function (response) {
            var d = response.data;
            $('#idKopurua, #idKopuruaHasiera').text(d.nireKopurua);

            if (d.iruzkinak.length === 0) {
                $('#idContainerIruzkinak').html('<p>Oraindik ez dago iruzkinik.</p>');
                return;
            }

            // Taula sortu. .text() erabiltzen da: HTML-a ez da interpretatzen (XSS-aren aurka)
            var taula = $('<table class="bh-table"><thead><tr>' +
                '<th>ID</th><th>Erabiltzailea</th><th>Mezua</th><th>Data</th><th>Kudeaketa</th>' +
                '</tr></thead><tbody></tbody></table>');

            d.iruzkinak.forEach(function (i) {
                var btn = $('<button type="button" class="bh-btn bh-btn-danger bh-btn-txikia">Ezabatu</button>');
                btn.on('click', function () { iruzkinaEzabatu(i.id); });
                $('<tr>')
                    .append($('<td>').text(i.id))
                    .append($('<td>').text(i.erabiltzailea))
                    .append($('<td class="bh-mezua-gelaxka">').text(i.mezua))
                    .append($('<td>').text(i.data))
                    .append($('<td>').append(btn))
                    .appendTo(taula.find('tbody'));
            });

            $('#idContainerIruzkinak').empty().append(taula);
        },
        error: ajaxErrorea
    });
}

// Iruzkin berria bidali
function iruzkinaGehitu() {
    var testua = document.getElementById('inMezua').value.trim();
    if (testua === '') { mezua('Idatzi iruzkin bat lehenengo.', true); return; }

    var paramData = { 'mezua': testua };

    $.ajax({
        url: API + "?ekintza=iruzkinaGehitu",
        type: 'POST',
        dataType: 'json',
        data: { param: JSON.stringify(paramData) },
        success: function (response) {
            mezua(response.msg, !ondo(response));
            if (ondo(response)) { document.getElementById('inMezua').value = ''; }
            getIruzkinak();                                   // zerrenda berriz kargatu
        },
        error: ajaxErrorea
    });
}

// Iruzkina ezabatu (taulako botoitik edo ID-a idatzita)
function iruzkinaEzabatu(id) {
    id = parseInt(id, 10);
    if (!id || id < 1) { mezua('Idatzi ID zuzen bat.', true); return; }
    if (!confirm('Ziur zaude ' + id + ' IDa duen iruzkina ezabatu nahi duzula?')) { return; }

    var paramData = { 'id': id };

    $.ajax({
        url: API + "?ekintza=iruzkinaEzabatu",
        type: 'POST',
        dataType: 'json',
        data: { param: JSON.stringify(paramData) },
        success: function (response) {
            mezua(response.msg, !ondo(response));
            document.getElementById('inIdEzabatu').value = '';
            getIruzkinak();                                   // zerrenda berriz kargatu
        },
        error: ajaxErrorea
    });
}

// ---------------------------------------------------------------------------
// SENTSOREAK (MongoDB)
// ---------------------------------------------------------------------------
function zenb(x, hamartarrak) {
    return (x === null || x === undefined) ? '-' : Number(x).toFixed(hamartarrak);
}

function getSentsoreak() {
    $.ajax({
        url: API + "?ekintza=sentsoreak",
        dataType: 'json',
        success: function (response) {
            var b = response.data.batezbestekoa;
            var laburpena = '🌡️ ' + zenb(b.tenperatura, 2) + ' °C  |  💧 ' + zenb(b.hezetasuna, 2) +
                ' %  |  🔊 ' + zenb(b.zarata, 1) + ' dB  |  🌊 ' + zenb(b.ura, 0) + ' %';

            $('#idBatezbestekoa').empty()
                .append($('<strong>').text('Eguneko batez bestekoa (' + b.eguna + '): '))
                .append(document.createTextNode(laburpena));
            $('#idLaburpenaHasiera').text(laburpena);

            var taula = $('<table class="bh-table"><thead><tr>' +
                '<th>Data</th><th>Tenperatura (°C)</th><th>Hezetasuna (%)</th>' +
                '<th>Zarata (dB)</th><th>Ur-maila</th><th>Egoera</th>' +
                '</tr></thead><tbody></tbody></table>');

            response.data.irakurketak.forEach(function (r) {
                $('<tr>')
                    .toggleClass('bh-alerta', r.alerta)
                    .append($('<td>').text(r.data))
                    .append($('<td>').text(zenb(r.tenperatura, 2) + ' °C'))
                    .append($('<td>').text(zenb(r.hezetasuna, 2) + ' %'))
                    .append($('<td>').text(zenb(r.zarata, 1) + ' dB'))
                    .append($('<td>').text(zenb(r.ura, 0) + ' % (raw: ' + r.uraRaw + ')'))
                    .append($('<td>').append($('<strong>').text(r.alerta ? 'Alerta' : 'Normala')))
                    .appendTo(taula.find('tbody'));
            });

            $('#idContainerSentsoreak').empty().append(taula);
        },
        error: function (xhr) {
            $('#idContainerSentsoreak').html('<p>Ezin izan dira sentsoreen datuak kargatu.</p>');
            ajaxErrorea(xhr);
        }
    });
}

// ---------------------------------------------------------------------------
// Irisgarritasuna: kontraste handiko modua
// ---------------------------------------------------------------------------
function kontrasteaAldatu() {
    var aktibo = document.body.classList.toggle('high-contrast');
    try { localStorage.setItem('bhKontrastea', aktibo ? '1' : '0'); } catch (e) { /* ezer ez */ }
}
