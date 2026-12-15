<?php
/**
 * BioHealth Intraneta - zerbitzari aldeko API-a (PHP, fitxategi bakarra)
 *
 * Javascript-ek (js/app.js) $.ajax bidez deitzen dio fitxategi honi.
 * Ekintza "ekintza" parametroarekin aukeratzen da:
 *
 *   GET  api.php?ekintza=saioa             -> saioa irekita dagoen ala ez
 *   POST api.php?ekintza=login             -> param = {erabiltzailea, pasahitza}
 *   POST api.php?ekintza=logout            -> saioa itxi
 *   GET  api.php?ekintza=iruzkinak         -> iruzkin guztiak + nire kopurua
 *   POST api.php?ekintza=iruzkinaGehitu    -> param = {mezua}
 *   POST api.php?ekintza=iruzkinaEzabatu   -> param = {id}
 *   GET  api.php?ekintza=sentsoreak        -> MongoDB: eguneko batez bestekoa + azken 10
 *
 * Erantzun guztiak JSON dira:  {"msg": "success" | "error" | "<mezua>", "data": ...}
 */

// ---------------------------------------------------------------------------
// 0. Konfigurazioa
// ---------------------------------------------------------------------------
$host    = '192.168.10.3';      // db01 (MariaDB + MongoDB)
$db      = 'biohealth_db';
$user    = 'intra_user';        // rol_intranet_app: ikuspegiak + prozedurak bakarrik
$pass    = '********';          // (dokumentazio publikoan ezkutatuta)
$charset = 'utf8mb4';

$ldapHost = 'ldap://192.168.10.100';   // DC01 (Active Directory)
$domeinua = 'biohealth.local';

$mongoUri = 'mongodb://192.168.10.3:27017';

// ---------------------------------------------------------------------------
// 1. Saioa (PHP saio arrunta: nabigatzailea ixtean amaitzen da)
// ---------------------------------------------------------------------------
session_set_cookie_params(0, '/', '', isset($_SERVER['HTTPS']), true);
session_start();

header('Content-Type: application/json; charset=utf-8');

// JSON erantzuna bidali eta amaitu
function erantzun($msg, $data = null, $kodea = 200)
{
    http_response_code($kodea);
    echo json_encode(['msg' => $msg, 'data' => $data], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    exit();
}

// Javascript-ek POST bidez 'param' izenarekin bidalitako JSON-a irakurri
function parametroak()
{
    if (!isset($_POST['param'])) {
        erantzun('error: parametroak falta dira', null, 400);
    }
    $param = json_decode($_POST['param']);
    if (!is_object($param)) {
        erantzun('error: parametroak ez dira zuzenak', null, 400);
    }
    return $param;
}

// Saioa hasita ez badago, ezin da ezer egin
function saioaBeharrezkoa()
{
    if (empty($_SESSION['bh_user'])) {
        erantzun('error: saioa hasi behar da', null, 401);
    }
}

// Ekintzak eskatzen duen HTTP metodoa egiaztatu
function metodoa($m)
{
    if ($_SERVER['REQUEST_METHOD'] !== $m) {
        erantzun('error: metodo okerra', null, 405);
    }
}

// Datu-basera konektatu (PDO)
function konektatu()
{
    global $host, $db, $user, $pass, $charset;
    $dsn = "mysql:host=$host;dbname=$db;charset=$charset";
    $options = [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,   // erroreak salbuespen gisa
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,         // emaitzak array asoziatibo gisa
        PDO::ATTR_EMULATE_PREPARES   => false,                    // benetako prepared statement-ak
    ];
    return new PDO($dsn, $user, $pass, $options);
}

$ekintza = isset($_GET['ekintza']) ? $_GET['ekintza'] : '';

try {
    switch ($ekintza) {

        // -------------------------------------------------------------------
        // Saioa irekita dagoen jakin (orria kargatzean)
        // -------------------------------------------------------------------
        case 'saioa':
            if (!empty($_SESSION['bh_user'])) {
                erantzun('success', ['erabiltzailea' => $_SESSION['bh_user']]);
            }
            erantzun('success', null);
            break;

        // -------------------------------------------------------------------
        // LOGIN: 1) LDAP (Active Directory)  2) MariaDB (sp_login + bcrypt)
        // -------------------------------------------------------------------
        case 'login':
            metodoa('POST');
            $param = parametroak();
            $erab = isset($param->erabiltzailea) ? trim($param->erabiltzailea) : '';
            $pasa = isset($param->pasahitza) ? $param->pasahitza : '';

            if ($erab === '' || $pasa === '') {
                erantzun('error: erabiltzailea eta pasahitza bete behar dira', null, 400);
            }

            $ondo = false;
            $metodoa = '';

            // A) Active Directory (LDAP bind)
            if (function_exists('ldap_connect')) {
                $ldap = @ldap_connect($ldapHost);
                if ($ldap) {
                    ldap_set_option($ldap, LDAP_OPT_PROTOCOL_VERSION, 3);
                    ldap_set_option($ldap, LDAP_OPT_REFERRALS, 0);
                    ldap_set_option($ldap, LDAP_OPT_NETWORK_TIMEOUT, 3);
                    if (@ldap_bind($ldap, $erab . '@' . $domeinua, $pasa)) {
                        $ondo = true;
                        $metodoa = 'LDAP';
                    }
                    @ldap_unbind($ldap);
                }
            }

            // B) Ordezkoa: MariaDB-ko sp_login prozedura + password_verify (bcrypt)
            if (!$ondo) {
                $pdo = konektatu();
                $stmt = $pdo->prepare('CALL sp_login(:erab)');
                $stmt->bindParam(':erab', $erab);
                $stmt->execute();
                $lerroa = $stmt->fetch();
                $stmt->closeCursor();
                if ($lerroa && password_verify($pasa, $lerroa['password_hash'])) {
                    $ondo = true;
                    $metodoa = 'MariaDB';
                }
            }

            if (!$ondo) {
                erantzun('error: erabiltzailea edo pasahitza okerra da', null, 401);
            }

            session_regenerate_id(true);           // saio-finkapenaren aurka
            $_SESSION['bh_user'] = $erab;
            erantzun('success', ['erabiltzailea' => $erab, 'metodoa' => $metodoa]);
            break;

        // -------------------------------------------------------------------
        // LOGOUT
        // -------------------------------------------------------------------
        case 'logout':
            metodoa('POST');
            $_SESSION = [];
            session_destroy();
            erantzun('success: saioa itxi da');
            break;

        // -------------------------------------------------------------------
        // IRUZKINAK: v_iruzkinak ikuspegia + fn_iruzkin_kopurua funtzioa
        // -------------------------------------------------------------------
        case 'iruzkinak':
            saioaBeharrezkoa();
            $pdo = konektatu();

            $stmt = $pdo->prepare('SELECT id, erabiltzailea, mezua, data FROM v_iruzkinak');
            $stmt->execute();
            $iruzkinak = $stmt->fetchAll();

            $stmt = $pdo->prepare('SELECT fn_iruzkin_kopurua(:erab) AS kop');
            $stmt->bindParam(':erab', $_SESSION['bh_user']);
            $stmt->execute();
            $kop = (int)$stmt->fetchColumn();

            erantzun('success', ['iruzkinak' => $iruzkinak, 'nireKopurua' => $kop]);
            break;

        // -------------------------------------------------------------------
        // IRUZKINA GEHITU: sp_gehitu_iruzkina prozedura
        // -------------------------------------------------------------------
        case 'iruzkinaGehitu':
            metodoa('POST');
            saioaBeharrezkoa();
            $param = parametroak();
            $mezua = isset($param->mezua) ? trim($param->mezua) : '';
            if ($mezua === '') {
                erantzun('error: mezua hutsik dago', null, 400);
            }
            if (mb_strlen($mezua) > 1000) {
                erantzun('error: mezua luzeegia da (gehienez 1000 karaktere)', null, 400);
            }

            $pdo = konektatu();
            // Egilea saiotik hartzen da, ez nabigatzailetik (ezin da faltsutu)
            $stmt = $pdo->prepare('CALL sp_gehitu_iruzkina(:erab, :mezua)');
            $stmt->bindParam(':erab', $_SESSION['bh_user']);
            $stmt->bindParam(':mezua', $mezua);
            $stmt->execute();
            $zenbat = $stmt->rowCount();
            $stmt->closeCursor();

            if ($zenbat > 0) {
                erantzun('Success: iruzkina argitaratu da.');
            }
            erantzun('fail: ezin izan da iruzkina gorde.');
            break;

        // -------------------------------------------------------------------
        // IRUZKINA EZABATU: sp_ezabatu_iruzkina (triggerrak historikoa betetzen du)
        // -------------------------------------------------------------------
        case 'iruzkinaEzabatu':
            metodoa('POST');
            saioaBeharrezkoa();
            $param = parametroak();
            $id = isset($param->id) ? (int)$param->id : 0;
            if ($id <= 0) {
                erantzun('error: ID okerra', null, 400);
            }

            $pdo = konektatu();
            $stmt = $pdo->prepare('CALL sp_ezabatu_iruzkina(:id)');
            $stmt->bindParam(':id', $id, PDO::PARAM_INT);
            $stmt->execute();
            $zenbat = $stmt->rowCount();
            $stmt->closeCursor();

            // rowCount()-ek triggerrak historikoa-n txertatutako lerroa ere zenbatzen du
            if ($zenbat > 0) {
                erantzun('Success: iruzkina ezabatu da.');
            }
            erantzun('fail: ez da iruzkinik aurkitu ID horrekin.');
            break;

        // -------------------------------------------------------------------
        // SENTSOREAK: MongoDB (biohealth_nosql.lecturas_sensores)
        // -------------------------------------------------------------------
        case 'sentsoreak':
            saioaBeharrezkoa();
            if (!class_exists('MongoDB\\Driver\\Manager')) {
                erantzun('error: MongoDB PHP hedapena ez dago instalatuta', null, 500);
            }
            $manager = new MongoDB\Driver\Manager($mongoUri);

            // A) Gaurko batez bestekoa (agregazioa)
            $gaur = date('Y-m-d');
            $cmd = new MongoDB\Driver\Command([
                'aggregate' => 'lecturas_sensores',
                'pipeline'  => [
                    ['$match' => ['fecha_texto' => new MongoDB\BSON\Regex('^' . $gaur)]],
                    ['$group' => [
                        '_id'      => null,
                        'avg_temp' => ['$avg' => '$temperatura'],
                        'avg_hum'  => ['$avg' => '$humedad'],
                        'avg_db'   => ['$avg' => '$db_aprox'],
                        'avg_agua' => ['$avg' => '$nivel_agua'],
                    ]],
                ],
                'cursor' => new stdClass(),
            ]);
            $stats = current($manager->executeCommand('biohealth_nosql', $cmd)->toArray());

            $batezbestekoa = [
                'eguna'       => $gaur,
                'tenperatura' => $stats ? round($stats->avg_temp, 2) : null,
                'hezetasuna'  => $stats ? round($stats->avg_hum, 2) : null,
                'zarata'      => $stats ? round($stats->avg_db, 1) : null,
                'ura'         => $stats ? round($stats->avg_agua, 0) : null,
            ];

            // B) Azken 10 irakurketak
            $query = new MongoDB\Driver\Query([], ['sort' => ['fecha' => -1], 'limit' => 10]);
            $irakurketak = [];
            foreach ($manager->executeQuery('biohealth_nosql.lecturas_sensores', $query) as $doc) {
                $t = (float)($doc->temperatura ?? 0);
                $h = (float)($doc->humedad ?? 0);
                $z = (float)($doc->db_aprox ?? 0);
                $u = (float)($doc->nivel_agua ?? 0);
                $irakurketak[] = [
                    'data'        => (string)($doc->fecha_texto ?? '-'),
                    'tenperatura' => $t,
                    'hezetasuna'  => $h,
                    'zarata'      => $z,
                    'ura'         => $u,
                    'uraRaw'      => (int)($doc->agua_raw ?? 0),
                    'alerta'      => ($t > 28.0 || $h > 70.0 || $z > 75.0 || $u > 80.0),
                ];
            }

            erantzun('success', ['batezbestekoa' => $batezbestekoa, 'irakurketak' => $irakurketak]);
            break;

        default:
            erantzun('error: ekintza ezezaguna', null, 400);
    }
} catch (\PDOException $e) {
    error_log('BioHealth API (PDO): ' . $e->getMessage());
    erantzun('error: datu-basearekin arazo bat egon da', 0, 500);
} catch (\Exception $e) {
    error_log('BioHealth API: ' . $e->getMessage());
    erantzun('error: zerbitzariko errorea', 0, 500);
}
