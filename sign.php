<?php
session_start();
header('Content-Type: application/json');
$secret = getenv('SSO_SECRET') ?: 'y7110@7714King-742013';
$u = $_SESSION['user'] ?? null;
if (!$u) { http_response_code(401); echo json_encode(['error' => 'not logged in']); exit; }
$site = preg_replace('/[^a-z]/', '', strtolower($_GET['site'] ?? 'ixl'));
$payload = ['u' => $u, 'site' => $site, 'exp' => round(microtime(true) * 1000) + 120000];
$body = base64_encode(json_encode($payload));
$sig = hash_hmac('sha256', $body, $secret);
echo json_encode(['url' => 'https://forms-production-606b.up.railway.app/enter?t=' . urlencode($body) . '&s=' . $sig]);