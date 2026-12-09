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
            $pl[$slot] = array('db' => $p['db'], 'heat' => $p['heat'], 'mic' => $p['mic'], 'fz' => $p['fz'], 'up' => isset($p['up']) ? $p['up'] : 0, 'wp' => isset($p['wp']) ? $p['wp'] : 'krist', 'age' => round($now - $p['seen'], 1));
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
    if ($now - $s['wt'] > 120) { $res = array('err' => 'raum'); $save = false; }
    else if ($a === 'info') {
        $taken = array();
        foreach ($s['players'] as $slot => $p) if ($now - $p['seen'] < 15) $taken[] = (int)$slot;
        $res['taken'] = $taken; $save = false;
    } else {
        $slot = isset($in['slot']) ? (int)$in['slot'] : -1;
        $tok = isset($in['tok']) ? substr((string)$in['tok'], 0, 40) : '';
        if ($slot < 0 || $slot > 7 || $tok === '') { $res = array('err' => 'platz'); $save = false; }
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
                        'wp' => isset($in['wp']) ? preg_replace('/[^a-z]/', '', substr((string)$in['wp'], 0, 8)) : 'krist'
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
