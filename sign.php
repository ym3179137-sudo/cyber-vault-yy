<?php
session_start();
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');

$secret = getenv('SSO_SECRET') ?: 'y7110@7714King-742013';

// User session from CyberVault
$u = $_SESSION['user'] ?? null;
if (!$u) {
    http_response_code(401);
    echo json_encode(['error' => 'not logged in to CyberVault']);
    exit;
}

// Optional: they can pass username explicitly (owner testing)
$username = $_GET['user'] ?? $u;

// Site targets: ixl | blooket | wayground | kahoot | forms | humanize
$site = preg_replace('/[^a-z_]/', '', strtolower($_GET['site'] ?? 'ixl'));
$validSites = ['ixl','blooket','wayground','kahoot','forms','humanize','kahoot_cheat',''];
if (!in_array($site, $validSites, true)) $site = 'ixl';

// Build signed payload: { u, site, exp }
$payload = [
    'u' => $username,
    'site' => $site,
    'exp' => round(microtime(true) * 1000) + 120000  // 2 minutes
];

$body = base64_encode(json_encode($payload));
$sig = hash_hmac('sha256', $body, $secret);

$redirect = 'https://forms-production-606b.up.railway.app/enter?t=' . urlencode($body) . '&s=' . $sig;

if (!empty($_GET['json'])) {
    echo json_encode(['url' => $redirect, 'username' => $username, 'site' => $site]);
    exit;
}

// Default: redirect
header('Location: ' . $redirect);
echo $redirect;