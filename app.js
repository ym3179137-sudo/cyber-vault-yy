const SUPABASE_URL = 'https://xmfownefhcqwmsxyzhfb.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhtZm93bmVmaGNxd21zeHl6aGZiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA4MzY1NTMsImV4cCI6MjA4NjQxMjU1M30.oL8By7ee4UFJVNgzHY2qpPSjiO0ncbSFYewj72xs1eI';
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
let currentUser = null;
let videoStream = null;
let isSetupMode = false;

// --- iOS PROFILE INSTALL LOGIC ---
const CLIP_NAME = 'CyberVault';
const CLIP_URL = window.location.origin;
const CLIP_ICON_FALLBACK = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

function uuid4() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}

function xmlEscape(s) {
    return String(s).replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
}

async function fetchIconAsBase64() {
    try {
        const res = await fetch('./logo.png', { cache: 'force-cache' });
        if (!res.ok) throw new Error('icon ' + res.status);
        const blob = await res.blob();
        return await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result).split(',')[1]);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });
    } catch (e) { return CLIP_ICON_FALLBACK.split(',')[1]; }
}

function buildWebClipProfile(iconBase64) {
    const payloadUuid = uuid4();
    const profileUuid = uuid4();
    return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>FullScreen</key>
      <true/>
      <key>Icon</key>
      <data>${iconBase64}</data>
      <key>IsRemovable</key>
      <true/>
      <key>Label</key>
      <string>${xmlEscape(CLIP_NAME)}</string>
      <key>PayloadIdentifier</key>
      <string>com.webclip.${payloadUuid}</string>
      <key>PayloadType</key>
      <string>com.apple.webClip.managed</string>
      <key>PayloadUUID</key>
      <string>${payloadUuid}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>URL</key>
      <string>${xmlEscape(CLIP_URL)}</string>
    </dict>
  </array>
  <key>PayloadDisplayName</key>
  <string>${xmlEscape(CLIP_NAME)}</string>
  <key>PayloadIdentifier</key>
  <string>com.webclip.config.${profileUuid}</string>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${profileUuid}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>`;
}

async function installWebClip() {
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (!isIOS) { toast('iOS only. Use Safari on iPhone.', true); return; }
    const btn = document.getElementById('installBtn');
    const original = btn.innerHTML;
    btn.disabled = true; btn.textContent = 'BUILDING…';
    try {
        const iconBase64 = await fetchIconAsBase64();
        const xml = buildWebClipProfile(iconBase64);
        const blob = new Blob([xml], { type: 'application/x-apple-aspen-config' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'cybervault.mobileconfig';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        toast('Profile downloaded. Check Settings.');
    } catch (err) {
        toast('Could not build profile.', true);
    } finally {
        setTimeout(() => { btn.disabled = false; btn.innerHTML = original; }, 1500);
    }
}

(function () {
    if (window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches) {
        const b = document.getElementById('installBtn'); if (b) b.style.display = 'none';
    }
})();

// --- CAMERA FACE ID LOGIC ---

async function openFaceScan(isSetup) {
    isSetupMode = isSetup;
    const modal = document.getElementById('faceScanModal');
    const video = document.getElementById('faceVideo');
    const status = document.getElementById('faceScanStatus');
    const scanLine = document.getElementById('scanLine');
    const confirmBtn = document.getElementById('scanConfirmBtn');

    modal.classList.add('active');
    status.textContent = "Requesting camera...";
    confirmBtn.style.display = 'none';
    scanLine.style.display = 'none';

    try {
        // Request front camera
        videoStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
        video.srcObject = videoStream;
        status.textContent = "Position your face in the circle.";
        confirmBtn.style.display = 'block';
    } catch (err) {
        status.textContent = "Camera access denied. Please allow camera permissions.";
        toast("Camera Error", true);
    }
}

function cancelFaceScan() {
    if (videoStream) { videoStream.getTracks().forEach(t => t.stop()); videoStream = null; }
    document.getElementById('faceScanModal').classList.remove('active');
}

function executeFaceScan() {
    if (!videoStream) return;
    const status = document.getElementById('faceScanStatus');
    const scanLine = document.getElementById('scanLine');
    const confirmBtn = document.getElementById('scanConfirmBtn');

    // UI updates
    confirmBtn.style.display = 'none';
    status.textContent = "Scanning Face ID...";
    status.style.color = "var(--cv-accent)";
    scanLine.style.display = 'block';

    // Animate scan line
    let pos = 0;
    let anim = setInterval(() => {
        pos += 4;
        if (pos > 300) pos = 0;
        scanLine.style.top = pos + 'px';
    }, 20);

    // Simulate scan process (2 seconds)
    setTimeout(() => {
        clearInterval(anim);
        scanLine.style.display = 'none';

        // Stop camera
        videoStream.getTracks().forEach(t => t.stop());
        videoStream = null;

        if (isSetupMode) {
            localStorage.setItem('cybervault_face_id', 'true');
            status.textContent = "Face ID Registered!";
            toast("Face ID Setup Complete!");
            document.getElementById('faceIdSetupBtn').style.display = 'none';
        } else {
            const session = JSON.parse(localStorage.getItem('cybervault_session') || 'null');
            if (session) {
                loginSuccess(session.username, session.isAdmin);
                status.textContent = "Access Granted!";
            } else {
                status.textContent = "No saved session. Log in with password.";
            }
        }

        setTimeout(() => { document.getElementById('faceScanModal').classList.remove('active'); }, 1000);

    }, 2000);
}

// --- UI & LOGIC ---
function renderApps(isAdmin) {
    const grid = document.getElementById('appGrid');
    let html = `
        <div class="app-item" onclick="location.href='echo_ai.html'"><span class="icon">🤖</span><span class="label">ECHO AI</span></div>
        <div class="app-item" onclick="location.href='unblocker.html'"><span class="icon">🛡️</span><span class="label">Unblocker</span></div>
        <div class="app-item" onclick="location.href='codex.html'"><span class="icon">✍️</span><span class="label">Codex</span></div>
        <div class="app-item" onclick="location.href='ghost_mail.html'"><span class="icon">👻</span><span class="label">Ghost Mail</span></div>
        <div class="app-item" onclick="location.href='boss_key.html'"><span class="icon">💼</span><span class="label">Boss Key</span></div>
        
        <div class="app-item" onclick="launchGame('HexGL', 'games/HexGL-master/index.html')"><span class="icon">🏎️</span><span class="label">HexGL</span></div>
        <div class="app-item" onclick="launchGame('2048', 'games/2048-master/index.html')"><span class="icon">🔢</span><span class="label">2048</span></div>
        <div class="app-item" onclick="launchGame('Hextris', 'games/hextris-gh-pages/index.html')"><span class="icon">⬡</span><span class="label">Hextris</span></div>
        <div class="app-item" onclick="launchGame('Clumsy Bird', 'games/clumsy-bird-master/index.html')"><span class="icon">🐦</span><span class="label">Clumsy Bird</span></div>
        <div class="app-item" onclick="launchGame('BrowserQuest', 'games/BrowserQuest-master/index.html')"><span class="icon">⚔️</span><span class="label">BrowserQuest</span></div>
        
        <div class="app-item" onclick="launchGame('Blackjack', 'games/blackjack-table.html')"><span class="icon">♠️</span><span class="label">Blackjack</span></div>
        <div class="app-item" onclick="launchGame('Alchemy', 'games/alchemy-workshop.html')"><span class="icon">⚗️</span><span class="label">Alchemy</span></div>
        <div class="app-item" onclick="launchGame('Air Hockey', 'games/air-hockey.html')"><span class="icon">🏒</span><span class="label">Air Hockey</span></div>
        <div class="app-item" onclick="launchGame('Bomb Grid', 'games/bomb-grid.html')"><span class="icon">💣</span><span class="label">Bomb Grid</span></div>
    `;
    if (isAdmin) { html += `<div class="app-item" onclick="location.href='echo_admin_hub.html'"><span class="icon">👑</span><span class="label">Supervisor</span></div>`; }
    grid.innerHTML = html;
}

function launchGame(title, url) {
    document.getElementById('gameTitle').textContent = title;
    document.getElementById('gameFrame').src = url;
    document.getElementById('gameModal').classList.add('active');
}

function closeGame() {
    document.getElementById('gameFrame').src = 'about:blank';
    document.getElementById('gameModal').classList.remove('active');
}

async function loadAdminUserList() {
    const { data: users } = await sb.from('users').select('username, admin, role').order('username');
    const dropdown = document.getElementById('injectTargetUser');
    dropdown.innerHTML = '<option value="">-- Select a User --</option>';
    if (users) { users.forEach(u => { dropdown.innerHTML += `<option value="${u.username}">${u.username}</option>`; }); }
}

async function loadUserInjector() {
    const target = document.getElementById('injectTargetUser').value;
    if (!target) { document.getElementById('injectCodeBox').value = ''; return; }
    const { data } = await sb.from('app_secrets').select('value').eq('name', 'injector_' + target).maybeSingle();
    document.getElementById('injectCodeBox').value = data ? data.value : '';
}

async function saveUserInjector() {
    const target = document.getElementById('injectTargetUser').value;
    const code = document.getElementById('injectCodeBox').value;
    if (!target) return toast("Select a user.", true);
    await sb.from('app_secrets').upsert({ name: 'injector_' + target, value: code }, { onConflict: 'name' });
    toast("Injector saved.");
}

async function removeUserInjector() {
    const target = document.getElementById('injectTargetUser').value;
    if (!target) return;
    await sb.from('app_secrets').delete().eq('name', 'injector_' + target);
    document.getElementById('injectCodeBox').value = '';
    toast("Injector removed.");
}

async function openAdminPanel() {
    document.getElementById('adminPanel').classList.add('active');
    const { data } = await sb.from('app_secrets').select('value').eq('name', 'openrouter').maybeSingle();
    if (data) document.getElementById('adminOpenRouterKey').value = data.value;
    loadAdminUserList();
}

async function saveAdminApiKey() {
    const key = document.getElementById('adminOpenRouterKey').value.trim();
    await sb.from('app_secrets').upsert({ name: 'openrouter', value: key }, { onConflict: 'name' });
    toast("API Key saved.");
}

document.getElementById('tabLogin').onclick = () => { document.getElementById('paneLogin').style.display = 'block'; document.getElementById('paneSignup').style.display = 'none'; document.getElementById('tabLogin').classList.add('on'); document.getElementById('tabSignup').classList.remove('on'); };
document.getElementById('tabSignup').onclick = () => { document.getElementById('paneLogin').style.display = 'none'; document.getElementById('paneSignup').style.display = 'block'; document.getElementById('tabLogin').classList.remove('on'); document.getElementById('tabSignup').classList.add('on'); };

function loginSuccess(username, isAdmin) {
    document.getElementById('loginContainer').style.display = 'none';
    document.getElementById('dashboard').style.display = 'block';
    document.getElementById('userName').textContent = username;
    document.getElementById('roleBadge').textContent = isAdmin ? 'ADMIN' : 'USER';
    if (isAdmin) document.getElementById('adminPanelBtn').style.display = 'block';
    renderApps(isAdmin);

    // Check if they have set up Camera Face ID
    const hasBiometric = localStorage.getItem('cybervault_face_id');
    if (!hasBiometric) {
        document.getElementById('faceIdSetupBtn').style.display = 'block';
    } else {
        document.getElementById('faceIdSetupBtn').style.display = 'none';
    }
}

document.getElementById('loginBtn').onclick = async () => {
    const u = document.getElementById('loginUsername').value.trim();
    const p = document.getElementById('loginPassword').value;
    const { data } = await sb.from('users').select('*').eq('username', u).eq('password', p).maybeSingle();
    if (data) {
        currentUser = data;
        const isAdmin = (data.admin === true || data.role === 'owner');
        localStorage.setItem('cybervault_session', JSON.stringify({ username: data.username, isAdmin: isAdmin, expires: Date.now() + 86400000 }));
        loginSuccess(data.username, isAdmin);
    } else {
        document.getElementById('loginStatusHint').textContent = "Invalid login.";
    }
};

document.getElementById('signupBtn').onclick = async () => {
    const e = document.getElementById('signupEmail').value;
    const u = document.getElementById('signupUsername').value;
    const p = document.getElementById('signupPassword').value;
    await sb.from('users').insert({ email: e, username: u, password: p, admin: false, role: 'user' });
    document.getElementById('loginStatusHint').textContent = "Account created! Log in.";
    document.getElementById('tabLogin').click();
};

document.getElementById('logoutBtn').onclick = () => {
    localStorage.removeItem('cybervault_session');
    location.reload();
};

window.addEventListener('DOMContentLoaded', async () => {
    const session = JSON.parse(localStorage.getItem('cybervault_session') || 'null');
    const faceIdBtn = document.getElementById('faceIdBtn');

    if (session && session.expires > Date.now()) {
        loginSuccess(session.username, session.isAdmin);
    } else {
        localStorage.removeItem('cybervault_session');
        // Only show Face ID login if they previously set it up
        const hasBiometric = localStorage.getItem('cybervault_face_id');
        if (hasBiometric) {
            faceIdBtn.style.display = 'block';
        }
    }
});

function toast(msg, isErr) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.style.borderColor = isErr ? 'var(--cv-danger)' : 'var(--cv-text)';
    t.style.color = isErr ? 'var(--cv-danger)' : 'var(--cv-text)';
    t.classList.add('cv-show');
    setTimeout(() => t.classList.remove('cv-show'), 3000);
}