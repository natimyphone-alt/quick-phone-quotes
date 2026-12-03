<?php
// Fotos del MyPhone Hub en Hostinger.
//   POST (ruta + foto): guarda la foto.   GET ?f=ruta: la devuelve.
// Solo para usuarios con sesión iniciada en el Hub (se verifica con Supabase).
// Los empleados solo pueden ver las fotos de los comunicados.
// Una vez por día borra las fotos de más de 6 meses y las de notas de crédito
// usadas hace más de 3 meses.

const SUPABASE_URL = 'https://tyezxomrupepysxjurfj.supabase.co';
const SUPABASE_KEY = 'sb_publishable_NCdzO3zzGgwKfvykdTtigA_HZjKeMiv';
const DIAS_FOTOS   = 180;

$BASE = dirname(__DIR__) . '/fotos-privadas';
if (!is_dir($BASE)) mkdir($BASE, 0755, true);
// La carpeta de fotos no se puede abrir desde internet: solo a través de este archivo
if (!is_file("$BASE/.htaccess")) file_put_contents("$BASE/.htaccess", "Require all denied\n");

function responder($codigo, $datos) {
  http_response_code($codigo);
  header('Content-Type: application/json');
  echo json_encode($datos);
  exit;
}

function llamar_supabase($metodo, $camino, $token = null, $cuerpo = null) {
  $ch = curl_init(SUPABASE_URL . $camino);
  $h = ['apikey: ' . SUPABASE_KEY, 'Content-Type: application/json'];
  $h[] = 'Authorization: Bearer ' . ($token ?: SUPABASE_KEY);
  curl_setopt_array($ch, [
    CURLOPT_CUSTOMREQUEST => $metodo, CURLOPT_HTTPHEADER => $h, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15,
  ]);
  if ($cuerpo !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($cuerpo));
  $r = curl_exec($ch);
  $codigo = curl_getinfo($ch, CURLINFO_HTTP_CODE);
  curl_close($ch);
  return [$codigo, $r];
}

// ¿El token es de un usuario del Hub? (se recuerda 10 minutos)
// Devuelve 'hub' (usuario del Hub), 'empleado' (solo puede ver fotos de comunicados) o false
function usuario_valido($BASE) {
  $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
  if (!$auth && function_exists('getallheaders')) {
    foreach (getallheaders() as $k => $v) if (strtolower($k) === 'authorization') $auth = $v;
  }
  if (!preg_match('/^Bearer\s+(.+)$/i', $auth, $m)) return false;
  $token = trim($m[1]);
  $cache = "$BASE/.sesiones";
  if (!is_dir($cache)) mkdir($cache, 0755, true);
  $marca = "$cache/" . sha1($token);
  if (is_file($marca) && time() - filemtime($marca) < 600) return trim(file_get_contents($marca)) ?: 'hub';
  [$codigo] = llamar_supabase('GET', '/auth/v1/user', $token);
  if ($codigo !== 200) return false;
  // Además tiene que estar cargado en la tabla usuarios con un rol...
  [$c2, $rol] = llamar_supabase('POST', '/rest/v1/rpc/reclamos_rol', $token, new stdClass());
  $rol = json_decode($rol, true);
  $tipo = ($c2 === 200 && is_string($rol) && $rol !== '') ? 'hub' : false;
  // ...o ser un empleado activo
  if (!$tipo) {
    [$c3, $yo] = llamar_supabase('POST', '/rest/v1/rpc/org_yo', $token, new stdClass());
    $yo = json_decode($yo, true);
    if ($c3 === 200 && is_array($yo) && ($yo['tipo'] ?? '') === 'empleado') $tipo = 'empleado';
  }
  if (!$tipo) return false;
  file_put_contents($marca, $tipo);
  return $tipo;
}

function ruta_segura($ruta) {
  $ruta = trim(str_replace('\\', '/', $ruta), '/');
  if ($ruta === '' || strpos($ruta, '..') !== false || !preg_match('#^[A-Za-z0-9_\-/]+\.jpg$#', $ruta)) return null;
  return $ruta;
}

// Limpieza diaria
function limpiar($BASE) {
  $marca = "$BASE/.ultima-limpieza";
  if (is_file($marca) && time() - filemtime($marca) < 86400) return;
  touch($marca);
  $limite = time() - DIAS_FOTOS * 86400;
  $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($BASE, FilesystemIterator::SKIP_DOTS));
  foreach ($it as $f) {
    // Las fotos de los comunicados al personal no se borran
    if (strpos(str_replace('\\', '/', $f->getPathname()), '/comunicados/') !== false) continue;
    if ($f->isFile() && substr($f->getFilename(), 0, 1) !== '.' && $f->getMTime() < $limite) @unlink($f->getPathname());
  }
  foreach (glob("$BASE/.sesiones/*") ?: [] as $s) if (time() - filemtime($s) > 3600) @unlink($s);
  // Notas de crédito usadas hace más de 3 meses: Supabase las borra y devuelve sus fotos
  [$codigo, $r] = llamar_supabase('POST', '/rest/v1/rpc/nc_purgar_usadas', null, new stdClass());
  if ($codigo === 200) {
    foreach (json_decode($r, true) ?: [] as $foto) {
      if (is_string($foto) && strpos($foto, 'h:') === 0 && ($rel = ruta_segura(substr($foto, 2)))) @unlink("$BASE/$rel");
    }
  }
}

$tipo = usuario_valido($BASE);
if (!$tipo) responder(401, ['ok' => false, 'error' => 'Sesión no válida']);
limpiar($BASE);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  if ($tipo !== 'hub') responder(403, ['ok' => false, 'error' => 'Sin permiso']);
  $rel = ruta_segura($_POST['ruta'] ?? '');
  if (!$rel) responder(400, ['ok' => false, 'error' => 'Ruta no válida']);
  if (empty($_FILES['foto']) || $_FILES['foto']['error'] !== UPLOAD_ERR_OK) responder(400, ['ok' => false, 'error' => 'No llegó la foto']);
  if ($_FILES['foto']['size'] > 8 * 1024 * 1024) responder(400, ['ok' => false, 'error' => 'La foto es muy grande']);
  $info = @getimagesize($_FILES['foto']['tmp_name']);
  if (!$info || $info[2] !== IMAGETYPE_JPEG) responder(400, ['ok' => false, 'error' => 'Solo fotos JPG']);
  $destino = "$BASE/$rel";
  if (!is_dir(dirname($destino))) mkdir(dirname($destino), 0755, true);
  if (!move_uploaded_file($_FILES['foto']['tmp_name'], $destino)) responder(500, ['ok' => false, 'error' => 'No se pudo guardar']);
  responder(200, ['ok' => true, 'ruta' => $rel]);
}

$rel = ruta_segura($_GET['f'] ?? '');
if ($rel && $tipo === 'empleado' && strpos($rel, 'comunicados/') !== 0) responder(403, ['ok' => false, 'error' => 'Sin permiso']);
if (!$rel || !is_file("$BASE/$rel")) responder(404, ['ok' => false, 'error' => 'La foto no existe o ya se borró']);
header('Content-Type: image/jpeg');
header('Cache-Control: private, max-age=86400');
readfile("$BASE/$rel");
