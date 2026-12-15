<?php
/*
Plugin Name: BioHealth Intranet & Sensor
Description: Conecta WordPress con biohealth_db (192.168.10.3) mediante vistas, funciones y procedimientos almacenados.
Version: 1.0
Author: BioHealth Taldea
*/

if (!defined('ABSPATH')) exit;

// 0. Bloquear todas las dependencias externas (Google Fonts y emojis de WP)
add_filter('astra_enable_google_fonts', '__return_false');
add_action('wp_enqueue_scripts', function() {
    wp_dequeue_style('astra-google-fonts');
    wp_deregister_style('astra-google-fonts');
}, 99);
remove_action('wp_head', 'print_emoji_detection_script', 7);
remove_action('wp_print_styles', 'print_emoji_styles');
// 0b. Google Fonts-en preconnect estekak kendu (Astra-k gehitzen ditu)
add_filter('wp_resource_hints', function ($urls, $relation) {
    if ($relation !== 'preconnect') { return $urls; }
    return array_values(array_filter($urls, function ($u) {
        $h = is_array($u) ? ($u['href'] ?? '') : $u;
        return strpos($h, 'fonts.googleapis.com') === false && strpos($h, 'fonts.gstatic.com') === false;
    }));
}, 99, 2);

// 1. Iniciar sesión PHP y cargar CSS local sin dependencias externas
add_action('init', function() {
    if (!session_id()) session_start();
});

add_action('wp_enqueue_scripts', function() {
    wp_enqueue_style('bh-estilo-local', plugin_dir_url(__FILE__) . 'css/estilo.css', array(), filemtime(__DIR__ . '/css/estilo.css'));
});

// 1B. Ocultar el menú y bloquear el resto de páginas si no hay sesión iniciada
add_filter('wp_nav_menu_objects', function($items) {
    if (!isset($_SESSION['bh_user'])) {
        return array_filter($items, function($item) {
            return stripos($item->title, 'Intranet') !== false;
        });
    }
    return $items;
});

add_action('template_redirect', function() {
    if (!isset($_SESSION['bh_user']) && !is_front_page() && !is_admin()) {
        wp_redirect(home_url('/'));
        exit;
    }
});

// 2. Conexión PDO a biohealth_db en 192.168.10.3
function bh_get_db() {
    $host = '192.168.10.3';
    $db   = 'biohealth_db';
    $user = 'intra_user';
    $pass = '********';   // (dokumentazio publikoan ezkutatuta)
    return new PDO("mysql:host=$host;dbname=$db;charset=utf8mb4", $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION
    ]);
}

// 3. SHORTCODE [bh_login] -> Login con contraseña encriptada y enlace a GLPI
add_shortcode('bh_login', function() {
    try {
        $pdo = bh_get_db();
    } catch (PDOException $e) {
        return "<div class='bh-box'><p style='color:red;'>Errorea datu-basearekin konektatzean: " . htmlspecialchars($e->getMessage()) . "</p></div>";
    }

    $error = '';

    if (isset($_GET['bh_logout'])) {
        unset($_SESSION['bh_user']);
        return "<div class='bh-box'><p>Saioa itxi duzu. <a href='?' class='bh-btn'>Berriz sartu</a></p></div>";
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['bh_login_submit'])) {
        $erab = trim($_POST['username']);
        $pass = $_POST['password'];
        $autentikatuta = false;

        // A) Intentar autenticar primero contra LDAP / Active Directory del dominio
        $ldap_host = "ldap://192.168.10.100"; // <-- PON AQUÍ LA IP DE TU CONTROLADOR DE DOMINIO
        $dominio   = "biohealth.local";     // <-- PON AQUÍ TU DOMINIO (ej. biohealth.local)

        if (function_exists('ldap_connect')) {
            $ldap = @ldap_connect($ldap_host);
            if ($ldap) {
                ldap_set_option($ldap, LDAP_OPT_PROTOCOL_VERSION, 3);
                ldap_set_option($ldap, LDAP_OPT_REFERRALS, 0);
                if (@ldap_bind($ldap, $erab . "@" . $dominio, $pass)) {
                    $autentikatuta = true;
                }
                @ldap_unbind($ldap);
            }
        }

        // B) Respaldo: validar contra sp_login en MariaDB (admin / usuarios locales)
        if (!$autentikatuta) {
            $stmt = $pdo->prepare("CALL sp_login(?)");
            $stmt->execute([$erab]);
            $user = $stmt->fetch(PDO::FETCH_ASSOC);
            $stmt->closeCursor();

            if ($user && password_verify($pass, $user['password_hash'])) {
                $autentikatuta = true;
            }
        }

        if ($autentikatuta) {
            $_SESSION['bh_user'] = $erab;
            echo "<script>window.location.href=window.location.href;</script>";
            exit;
        } else {
            $error = "<p style='color:#c62828; font-weight:bold;'>Erabiltzailea edo pasahitza okerra da.</p>";
        }
    }

    if (isset($_SESSION['bh_user'])) {
        return "<div class='bh-box' id='bh-main-box'>
                    <h3>Ongi etorri, " . htmlspecialchars($_SESSION['bh_user']) . "!</h3>
                    <p>Barne-sarea eta zerbitzuetarako sarbide zuzena:</p>
                    <a href='/glpi' target='_blank' class='bh-btn'>GLPI Ticketing-era sartu</a>
                    <a href='?bh_logout=1' class='bh-btn bh-btn-danger'>Saioa itxi</a>
                </div>";
    }

    return "<div class='bh-box' style='max-width:420px;'>
        <h3>BioHealth Intranet - Saioa Hasi</h3>
        $error
        <form method='POST'>
            <label>Erabiltzailea:</label>
            <input type='text' name='username' class='bh-input' required>
            <label>Pasahitza:</label>
            <input type='password' name='password' class='bh-input' required>
            <button type='submit' name='bh_login_submit' class='bh-btn' style='width:100%;'>Sartu</button>
        </form>
    </div>";
});

// 4. SHORTCODE [bh_iruzkinak] -> Comentarios (Vista + Función + Procedimientos)
add_shortcode('bh_iruzkinak', function() {
    if (!isset($_SESSION['bh_user'])) {
        return "<div class='bh-box'><p>Mesedez, hasi saioa iruzkinak ikusteko eta idazteko.</p></div>";
    }

    $pdo = bh_get_db();

    if ($_SERVER['REQUEST_METHOD'] === 'POST' && !empty($_POST['bh_mezua'])) {
        $stmt = $pdo->prepare("CALL sp_gehitu_iruzkina(?, ?)");
        $stmt->execute([$_SESSION['bh_user'], $_POST['bh_mezua']]);
        $stmt->closeCursor();
    }

    if (isset($_GET['bh_ezabatu'])) {
        $stmt = $pdo->prepare("CALL sp_ezabatu_iruzkina(?)");
        $stmt->execute([(int)$_GET['bh_ezabatu']]);
        $stmt->closeCursor();
    }

    // Consulta usando la VISTA v_iruzkinak y la FUNCIÓN fn_iruzkin_kopurua
    $iruzkinak = $pdo->query("SELECT id, erabiltzailea, mezua, data FROM v_iruzkinak")->fetchAll(PDO::FETCH_ASSOC);
    $stmt_kop = $pdo->prepare("SELECT fn_iruzkin_kopurua(?)");
    $stmt_kop->execute([$_SESSION['bh_user']]);
    $kop = $stmt_kop->fetchColumn();

    $html = "<div class='bh-box'>
        <h3>Langileen Iruzkinak (Zure iruzkin kopurua: $kop)</h3>
        <form method='POST'>
            <textarea name='bh_mezua' rows='3' class='bh-textarea' placeholder='Idatzi zure iruzkina hemen...' required></textarea>
            <button type='submit' class='bh-btn'>Argitaratu</button>
        </form>
        <hr>
        <h4>Iruzkinen Kudeaketa Panela</h4>
        <table class='bh-table'>
            <tr><th>Erabiltzailea</th><th>Mezua</th><th>Data</th><th>Kudeaketa</th></tr>";

    foreach ($iruzkinak as $i) {
        $html .= "<tr>
            <td>" . htmlspecialchars($i['erabiltzailea']) . "</td>
            <td>" . nl2br(htmlspecialchars($i['mezua'])) . "</td>
            <td>{$i['data']}</td>
            <td><a href='?bh_ezabatu={$i['id']}' class='bh-btn bh-btn-danger' style='padding:5px 10px;'>Ezabatu</a></td>
        </tr>";
    }
    return $html . "</table></div>";
});

// 5. SHORTCODE [bh_sentsorea] -> Media del día + Lecturas en tiempo real (MongoDB)
add_shortcode('bh_sentsorea', function() {
    if (!isset($_SESSION['bh_user'])) return "";

    try {
        $manager = new MongoDB\Driver\Manager("mongodb://192.168.10.3:27017");

        // A) Calcular la media del día actual (ej. "2026-11-26")
        $egunActual = date('Y-m-d');
        $cmd = new MongoDB\Driver\Command([
            'aggregate' => 'lecturas_sensores',
            'pipeline'  => [
                ['$match' => ['fecha_texto' => new MongoDB\BSON\Regex("^$egunActual")]],
                ['$group' => [
                    '_id'      => null,
                    'avg_temp' => ['$avg' => '$temperatura'],
                    'avg_hum'  => ['$avg' => '$humedad'],
                    'avg_db'   => ['$avg' => '$db_aprox'],
                    'avg_agua' => ['$avg' => '$nivel_agua']
                ]]
            ],
            'cursor' => new stdClass(),
        ]);
        $aggCursor = $manager->executeCommand('biohealth_nosql', $cmd);
        $stats = current($aggCursor->toArray());

        $mTemp = $stats ? number_format($stats->avg_temp, 2) : '-';
        $mHum  = $stats ? number_format($stats->avg_hum, 2)  : '-';
        $mDb   = $stats ? number_format($stats->avg_db, 1)   : '-';
        $mAgua = $stats ? number_format($stats->avg_agua, 0) : '-';

        // B) Últimas 10 lecturas en tiempo real
        $query = new MongoDB\Driver\Query([], [
            'sort'  => ['fecha' => -1],
            'limit' => 10
        ]);
        $cursor = $manager->executeQuery('biohealth_nosql.lecturas_sensores', $query);

        $html = "<div class='bh-box'>
            <h3>CPD Sentsorea (MongoDB - Zuzenean)</h3>
            <div style='background:#f1f5f9; border-left:4px solid #0f5c4c; padding:10px 14px; margin-bottom:14px; border-radius:4px; font-size:0.95em;'>
                <strong>Eguneko batez bestekoa ({$egunActual}):</strong> &nbsp;
                🌡️ {$mTemp} °C &nbsp;|&nbsp; 💧 {$mHum} % &nbsp;|&nbsp; 🔊 {$mDb} dB &nbsp;|&nbsp; 🌊 {$mAgua} %
            </div>
            <table class='bh-table'>
                <tr>
                    <th>Data</th>
                    <th>Tenperatura (°C)</th>
                    <th>Hezetasuna (%)</th>
                    <th>Zarata (dB)</th>
                    <th>Ur-maila</th>
                    <th>Egoera</th>
                </tr>";

        foreach ($cursor as $doc) {
            $temp    = floatval($doc->temperatura ?? 0);
            $hum     = floatval($doc->humedad ?? 0);
            $db      = floatval($doc->db_aprox ?? 0);
            $agua    = floatval($doc->nivel_agua ?? 0);
            $aguaRaw = intval($doc->agua_raw ?? 0);
            $data    = esc_html($doc->fecha_texto ?? '-');

            $egoera = ($temp > 28.0 || $hum > 70.0 || $db > 75.0 || $agua > 80.0) ? 'Alerta' : 'Normala';

            $html .= "<tr>
                <td>{$data}</td>
                <td>" . number_format($temp, 2) . " °C</td>
                <td>" . number_format($hum, 2) . " %</td>
                <td>" . number_format($db, 1) . " dB</td>
                <td>" . number_format($agua, 0) . " % (raw: {$aguaRaw})</td>
                <td><strong>{$egoera}</strong></td>
            </tr>";
        }

        return $html . "</table></div>";
    } catch (Exception $e) {
        return "<div class='bh-box'><p>Errorea MongoDB-rekin konektatzean: " . esc_html($e->getMessage()) . "</p></div>";
    }
});
