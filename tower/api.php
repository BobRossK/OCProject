<?php
// Aufgabensturm: Austausch zwischen Wand (Beamer) und iPads. Speichert je Raum eine kleine Datei in data/.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function out($x) { echo json_encode($x); exit; }

$a = isset($_GET['a']) ? $_GET['a'] : '';
if ($a === 'ping') out(array('ok' => 1, 'php' => PHP_VERSION));

$raw = file_get_contents('php://input');
if (strlen($raw) > 20000) out(array('err' => 'zu gross'));
$in = json_decode($raw, true);
if (!is_array($in)) $in = array();

$dir = __DIR__ . '/data';
if (!is_dir($dir)) {
    @mkdir($dir, 0755);
    @file_put_contents($dir . '/.htaccess', "Require all denied\nDeny from all\n");
    @file_put_contents($dir . '/index.html', '');
}

// ---------- Fragensatz (Multiple Choice) für Wand und iPads abrufen
function set_read($dir, $id) {
    if (!preg_match('/^[a-z0-9]{1,24}$/', $id)) return null;
    $f = $dir . '/set_' . $id . '.php';
    if (file_exists($f)) { $t = file($f); $x = json_decode(isset($t[1]) ? $t[1] : '', true); }
    else {
        // mitgelieferte Fragensätze liegen im Ordner sets/ (werden mit hochgeladen)
        $b = __DIR__ . '/sets/' . $id . '.json';
        if (!file_exists($b)) return null;
        $x = json_decode(file_get_contents($b), true);
        if (is_array($x)) $x['fest'] = 1;
    }
    return is_array($x) ? $x : null;
}
if ($a === 'qs') {
    $x = set_read($dir, isset($in['id']) ? (string)$in['id'] : '');
    if (!$x) out(array('err' => 'satz'));
    unset($x['src']);
    out(array('ok' => 1, 'set' => $x));
}

// ---------- Lehreransicht: Passwort und Protokolle
if (strpos($a, 't_') === 0) {
    $pwf = $dir . '/lehrer.php';
    $pw = isset($in['pw']) ? (string)$in['pw'] : '';
    if ($a === 't_state') out(array('set' => file_exists($pwf) ? 1 : 0));
    if ($a === 't_setpw') {
        if (file_exists($pwf)) out(array('err' => 'gesetzt'));
        if (strlen($pw) < 8) out(array('err' => 'kurz'));
        file_put_contents($pwf, "<?php exit; ?>\n" . password_hash($pw, PASSWORD_DEFAULT) . "\n", LOCK_EX);
        out(array('ok' => 1));
    }
    if (!file_exists($pwf)) out(array('err' => 'kein'));
    $ff = $dir . '/sperre.php';
    $fl = array('n' => 0, 'until' => 0);
    if (file_exists($ff)) { $t = file($ff); $x = json_decode(isset($t[1]) ? $t[1] : '', true); if (is_array($x)) $fl = $x; }
    if (time() < $fl['until']) out(array('err' => 'sperre', 'sek' => $fl['until'] - time()));
    $t = file($pwf);
    $hash = trim(isset($t[1]) ? $t[1] : '');
    if (!password_verify($pw, $hash)) {
        $fl['n']++;
        if ($fl['n'] >= 5) { $fl['until'] = time() + 120; $fl['n'] = 0; }
        file_put_contents($ff, "<?php exit; ?>\n" . json_encode($fl), LOCK_EX);
        usleep(600000);
        out(array('err' => 'pw'));
    }
    if ($fl['n'] > 0) @unlink($ff);
    if ($a === 't_list') {
        $list = array();
        foreach (glob($dir . '/log_*.php') as $f) {
            $list[] = array('id' => basename($f, '.php'), 'zeit' => filemtime($f), 'n' => max(0, count(file($f)) - 1));
        }
        out(array('ok' => 1, 'list' => $list));
    }
    if ($a === 't_sets') {
        $list = array();
        $ids = array();
        foreach ((array)glob($dir . '/set_*.php') as $f) $ids[substr(basename($f, '.php'), 4)] = 1;
        foreach ((array)glob(__DIR__ . '/sets/*.json') as $f) $ids[basename($f, '.json')] = 1;
        foreach (array_keys($ids) as $sid) {
            $x = set_read($dir, (string)$sid);
            if (!$x) continue;
            $nq = 0; foreach ($x['levels'] as $l) $nq += count($l['q']);
            // fest: 1 = mitgeliefert und unverändert, 2 = mitgeliefert, aber von Ihnen geändert
            $fest = !empty($x['fest']) ? 1 : (file_exists(__DIR__ . '/sets/' . $sid . '.json') ? 2 : 0);
            $list[] = array('id' => $x['id'], 'titel' => $x['titel'], 'nl' => count($x['levels']), 'nq' => $nq, 'fest' => $fest);
        }
        out(array('ok' => 1, 'list' => $list));
    }
    if ($a === 't_setget') {
        $x = set_read($dir, isset($in['id']) ? (string)$in['id'] : '');
        if (!$x) out(array('err' => 'satz'));
        out(array('ok' => 1, 'set' => $x));
    }
    if ($a === 't_setdel') {
        $sid = isset($in['id']) ? (string)$in['id'] : '';
        if (preg_match('/^[a-z0-9]{1,24}$/', $sid)) @unlink($dir . '/set_' . $sid . '.php');
        out(array('ok' => 1));
    }
    if ($a === 't_setsave') {
        $cut = function ($v, $n) { return (string)preg_replace('/^(.{0,' . $n . '}).*$/us', '$1', trim(strip_tags((string)$v))); };
        $titel = $cut(isset($in['titel']) ? $in['titel'] : '', 60);
        $lv = array();
        if (isset($in['levels']) && is_array($in['levels'])) foreach (array_slice($in['levels'], 0, 5) as $l) {
            if (!is_array($l) || !isset($l['q']) || !is_array($l['q'])) continue;
            $qs = array();
            foreach (array_slice($l['q'], 0, 200) as $q) {
                if (!is_array($q) || !isset($q['a']) || !is_array($q['a'])) continue;
                $an = array();
                foreach (array_slice($q['a'], 0, 6) as $x) { $x = $cut($x, 60); if ($x !== '') $an[] = $x; }
                $qt = $cut(isset($q['q']) ? $q['q'] : '', 160);
                if ($qt === '' || count($an) < 2) continue;
                $qs[] = array('q' => $qt, 'a' => $an, 'h' => $cut(isset($q['h']) ? $q['h'] : '', 120));
            }
            if (count($qs) >= 2) $lv[] = array('t' => $cut(isset($l['t']) ? $l['t'] : '', 40), 'boss' => empty($l['boss']) ? 0 : 1, 'q' => $qs);
        }
        if ($titel === '' || !count($lv)) out(array('err' => 'leer'));
        $sid = isset($in['id']) ? (string)$in['id'] : '';
        if (!preg_match('/^[a-z0-9]{1,24}$/', $sid) || !(file_exists($dir . '/set_' . $sid . '.php') || file_exists(__DIR__ . '/sets/' . $sid . '.json'))) {
            $base = substr(preg_replace('/[^a-z0-9]/', '', strtolower(strtr($titel, array('ä' => 'ae', 'ö' => 'oe', 'ü' => 'ue', 'ß' => 'ss', 'Ä' => 'ae', 'Ö' => 'oe', 'Ü' => 'ue')))), 0, 16);
            if ($base === '') $base = 'satz';
            $sid = $base; $n = 2;
            while (file_exists($dir . '/set_' . $sid . '.php') || file_exists(__DIR__ . '/sets/' . $sid . '.json')) $sid = $base . ($n++);
        }
        $src = isset($in['src']) ? substr((string)$in['src'], 0, 200000) : '';
        $js = json_encode(array('id' => $sid, 'titel' => $titel, 'levels' => $lv, 'src' => $src));
        if ($js === false) out(array('err' => 'leer'));
        file_put_contents($dir . '/set_' . $sid . '.php', "<?php exit; ?>\n" . $js . "\n", LOCK_EX);
        out(array('ok' => 1, 'id' => $sid));
    }
    $id = isset($in['id']) ? (string)$in['id'] : '';
    if (!preg_match('/^log_[0-9_]+$/', $id) || !file_exists($dir . '/' . $id . '.php')) out(array('err' => 'runde'));
    if ($a === 't_get') {
        $rows = array();
        foreach (array_slice(file($dir . '/' . $id . '.php'), 1) as $ln) { $r = json_decode($ln, true); if (is_array($r)) $rows[] = $r; }
        out(array('ok' => 1, 'rows' => $rows));
    }
    if ($a === 't_del') { @unlink($dir . '/' . $id . '.php'); out(array('ok' => 1)); }
    out(array('err' => 'aktion'));
}

$room = preg_replace('/\D/', '', isset($in['room']) ? (string)$in['room'] : '');
if (strlen($room) !== 3) out(array('err' => 'code'));

$dir = __DIR__ . '/data';
if (!is_dir($dir)) {
    @mkdir($dir, 0755);
    @file_put_contents($dir . '/.htaccess', "Require all denied\nDeny from all\n");
    @file_put_contents($dir . '/index.html', '');
}
$file = $dir . '/r' . $room . '.json';
$now = microtime(true);

if ($a !== 'w' && !file_exists($file)) out(array('err' => 'raum'));

$fp = fopen($file, 'c+');
if (!$fp) out(array('err' => 'speicher'));
flock($fp, LOCK_EX);
$s = json_decode(stream_get_contents($fp), true);
if (!is_array($s)) $s = array('key' => '', 'state' => null, 'wt' => 0, 'players' => array(), 'ev' => array());
$res = array('ok' => 1);
$save = true;

if ($a === 'w') {
    $key = isset($in['key']) ? substr((string)$in['key'], 0, 40) : '';
    if ($s['key'] !== '' && $s['key'] !== $key && $now - $s['wt'] < 600) {
        $res = array('err' => 'besetzt'); $save = false;
    } else {
        if ($s['key'] !== $key) { $s['players'] = array(); $s['ev'] = array(); }
        $s['key'] = $key;
        $s['state'] = isset($in['state']) ? $in['state'] : null;
        $s['wt'] = $now;
        $pl = array();
        foreach ($s['players'] as $slot => $p) {
            $pl[$slot] = array('db' => $p['db'], 'heat' => $p['heat'], 'mic' => $p['mic'], 'fz' => $p['fz'], 'up' => isset($p['up']) ? $p['up'] : 0, 'wp' => isset($p['wp']) ? $p['wp'] : 'krist', 'nm' => isset($p['nm']) ? $p['nm'] : '', 'age' => round($now - $p['seen'], 1));
        }
        $res['players'] = $pl;
        $res['ev'] = $s['ev'];
        $s['ev'] = array();
        // alte Räume aufräumen
        if (mt_rand(0, 200) === 0) {
            foreach (glob($dir . '/r*.json') as $f) if ($f !== $file && $now - filemtime($f) > 86400) @unlink($f);
        }
    }
} else {
    // Zahl der Türme meldet die Wand (8 oder 12)
    $max = (isset($s['state']['n']) && (int)$s['state']['n'] === 12) ? 12 : 8;
    if ($now - $s['wt'] > 120) { $res = array('err' => 'raum'); $save = false; }
    else if ($a === 'info') {
        $taken = array();
        foreach ($s['players'] as $slot => $p) if ($now - $p['seen'] < 15) $taken[] = (int)$slot;
        $res['taken'] = $taken; $res['max'] = $max; $save = false;
    } else {
        $slot = isset($in['slot']) ? (int)$in['slot'] : -1;
        $tok = isset($in['tok']) ? substr((string)$in['tok'], 0, 40) : '';
        if ($slot < 0 || $slot >= $max || $tok === '') { $res = array('err' => 'platz'); $save = false; }
        else {
            $k = (string)$slot;
            $cur = isset($s['players'][$k]) ? $s['players'][$k] : null;
            if ($cur && $cur['tok'] !== $tok && $now - $cur['seen'] < 15) { $res = array('err' => 'vergeben'); $save = false; }
            else if ($a === 'join') {
                $s['players'][$k] = array('tok' => $tok, 'seen' => $now, 'db' => -90, 'heat' => 0, 'mic' => 0, 'fz' => 0);
            } else if ($a === 'p') {
                if (!$cur || $cur['tok'] !== $tok) { $res = array('err' => 'neu'); $save = false; }
                else {
                    $s['players'][$k] = array(
                        'tok' => $tok, 'seen' => $now,
                        'db' => isset($in['db']) ? (float)$in['db'] : -90,
                        'heat' => isset($in['heat']) ? (int)$in['heat'] : 0,
                        'mic' => empty($in['mic']) ? 0 : 1,
                        'fz' => empty($in['fz']) ? 0 : 1,
                        'up' => isset($in['up']) ? max(0, min(5, (int)$in['up'])) : 0,
                        'wp' => isset($in['wp']) ? preg_replace('/[^a-z]/', '', substr((string)$in['wp'], 0, 8)) : 'krist',
                        'nm' => isset($in['nm']) ? (string)preg_replace('/^(.{0,14}).*$/us', '$1', trim((string)preg_replace('/[^\p{L} \-]/u', '', (string)$in['nm']))) : ''
                    );
                    if (isset($in['ev']) && is_array($in['ev'])) {
                        foreach (array_slice($in['ev'], 0, 20) as $e) {
                            if (!is_array($e) || count($s['ev']) >= 300) continue;
                            $s['ev'][] = array(
                                's' => $slot,
                                't' => isset($e['t']) ? substr((string)$e['t'], 0, 8) : '',
                                'k' => isset($e['k']) ? substr((string)$e['k'], 0, 8) : '',
                                'ok' => empty($e['ok']) ? 0 : 1
                            );
                        }
                    }
                    // Lernstand: jede Eingabe dauerhaft je Spielrunde ablegen (ohne Namen)
                    if (isset($in['lg']) && is_array($in['lg']) && is_array($s['state']) && isset($s['state']['run'])) {
                        $run = preg_replace('/\D/', '', (string)$s['state']['run']);
                        $lf = $dir . '/log_' . date('Ymd') . '_' . $room . '_' . $run . '.php';
                        $buf = file_exists($lf) ? '' : "<?php exit; ?>\n";
                        foreach (array_slice($in['lg'], 0, 30) as $e) {
                            if (!is_array($e)) continue;
                            $ln = @json_encode(array(
                                'ts' => time(), 's' => $slot, 'nm' => $s['players'][$k]['nm'],
                                'sd' => (isset($e['sd']) && $e['sd'] === 'R') ? 'R' : 'L',
                                'lv' => isset($e['lv']) ? max(0, min(4, (int)$e['lv'])) : 0,
                                'k' => isset($e['k']) ? preg_replace('/[^A-Za-z0-9]/', '', substr((string)$e['k'], 0, 8)) : '',
                                'sub' => isset($e['sub']) ? preg_replace('/[^A-Za-z0-9]/', '', substr((string)$e['sub'], 0, 14)) : '',
                                'q' => isset($e['q']) ? substr(strip_tags((string)$e['q']), 0, 400) : '',
                                'set' => (isset($s['state']['set']) && preg_match('/^[a-z0-9]{1,24}$/', (string)$s['state']['set'])) ? (string)$s['state']['set'] : '',
                                'a' => isset($e['a']) ? substr(strip_tags((string)$e['a']), 0, 130) : '',
                                'g' => isset($e['g']) ? substr(strip_tags((string)$e['g']), 0, 130) : '',
                                'ok' => empty($e['ok']) ? 0 : 1,
                                'ms' => isset($e['ms']) ? max(0, min(900000, (int)$e['ms'])) : 0,
                                'tr' => isset($e['tr']) ? max(1, min(99, (int)$e['tr'])) : 1,
                                'st' => isset($e['st']) ? max(0, min(3, (int)$e['st'])) : 0,
                                'h' => empty($e['h']) ? 0 : 1
                            ));
                            if ($ln !== false) $buf .= $ln . "\n";
                        }
                        if ($buf !== '') @file_put_contents($lf, $buf, FILE_APPEND | LOCK_EX);
                    }
                    $res['st'] = $s['state'];
                }
            } else { $res = array('err' => 'aktion'); $save = false; }
        }
    }
}

if ($save) { ftruncate($fp, 0); rewind($fp); fwrite($fp, json_encode($s)); fflush($fp); }
flock($fp, LOCK_UN);
fclose($fp);
out($res);
