<?php
declare(strict_types=1);
// Размещать на PHP-хостинге только после настройки документов и хранения в РФ.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
function reply(int $status, bool $ok): void {
    http_response_code($status);
    echo json_encode(['ok' => $ok]);
    exit;
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { header('Allow: POST'); reply(405, false); }
if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) reply(415, false);
$raw = file_get_contents('php://input', false, null, 0, 16385);
if ($raw === false || strlen($raw) > 16384) reply(413, false);
$data = json_decode($raw, true);
if (!is_array($data) || ($data['confirmation'] ?? false) !== true || ($data['consentVersion'] ?? '') !== 'v1' || ($data['website'] ?? '') !== '') reply(400, false);
$values = [];
foreach (['name'=>80, 'email'=>160, 'interest'=>120, 'message'=>1000] as $key=>$max) {
    $value = $data[$key] ?? null;
    if (!is_string($value)) reply(400, false);
    $value = trim($value);
    if (strlen($value) > $max * 4 || !preg_match('//u', $value) || mb_strlen($value, 'UTF-8') > $max || ($key !== 'interest' && $value === '')) reply(400, false);
    $values[$key] = $value;
}
if (!filter_var($values['email'], FILTER_VALIDATE_EMAIL)) reply(400, false);
$path = getenv('GAMESEARCH_DB');
$root = realpath($_SERVER['DOCUMENT_ROOT'] ?? '');
$dir = $path ? realpath(dirname($path)) : false;
if (!$path || !$dir || !$root || $dir === $root || str_starts_with($dir, $root . DIRECTORY_SEPARATOR) || !str_starts_with($path, DIRECTORY_SEPARATOR) || is_link($path)) reply(503, false);
try {
    umask(0077);
    $db = new PDO('sqlite:' . $dir . DIRECTORY_SEPARATOR . basename($path), null, null, [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
    $db->exec('PRAGMA busy_timeout=5000');
    $db->exec('CREATE TABLE IF NOT EXISTS requests (id INTEGER PRIMARY KEY, created_at TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, interest TEXT NOT NULL, message TEXT NOT NULL, consent_version TEXT NOT NULL)');
    $stmt = $db->prepare('INSERT INTO requests (created_at,name,email,interest,message,consent_version) VALUES (?,?,?,?,?,?)');
    $stmt->execute([gmdate('c'),$values['name'],$values['email'],$values['interest'],$values['message'],'v1']);
    reply(201, true);
} catch (Throwable $e) { error_log('GameSearch: request storage failed'); reply(503, false); }
