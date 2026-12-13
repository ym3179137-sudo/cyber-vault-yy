const SUPABASE_URL = 'https://xmfownefhcqwmsxyzhfb.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhtZm93bmVmaGNxd21zeHl6aGZiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA4MzY1NTMsImV4cCI6MjA4NjQxMjU1M30.oL8By7ee4UFJVNgzHY2qpPSjiO0ncbSFYewj72xs1eI';
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
let currentUser = null;

// --- FACE ID LOGIC ---

async function biometricUnlock() {
    if (!window.PublicKeyCredential) {
        alert("Biometrics not supported on this browser.");
        return;
    }
    try {
        const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
        if (!available) {
            alert("Face ID / Fingerprint is not set up on this device, or you are not on HTTPS.");
            return;
        }
        const credential = await navigator.credentials.get({
            publicKey: {
                challenge: new Uint8Array(32),
                rpId: window.location.hostname,
                userVerification: "required"
            }
        });
        if (credential) {
            const session = JSON.parse(localStorage.getItem('cybervault_session') || 'null');
            if (session) loginSuccess(session.username, session.isAdmin);
        }
    } catch (err) {
        alert("Face ID failed or cancelled.");
    }
}

// This is the function triggered by the button in the new modal
function confirmFaceId() {
    localStorage.setItem('cybervault_biometric_enabled', 'true');
    document.getElementById('faceIdModal').classList.remove('active');
    document.getElementById('faceIdSetupBtn').style.display = 'none';
    // Show a nice toast instead of alert
    toast("Face ID Enabled. Next time, log in with your face.");
}

// --- UI & LOGIC ---

function renderApps(isAdmin) {
    const grid = document.getElementById('appGrid');
    let html = `
        <div class="app-item" onclick="location.href='unblocker.html'"><span class="icon">🛡️</span><span class="label">Unblocker</span></div>
        <div class="app-item" onclick="location.href='codex.html'"><span class="icon">🧠</span><span class="label">Codex</span></div>
        <div class="app-item" onclick="location.href='ghost_mail.html'"><span class="icon">👻</span><span class="label">Ghost Mail</span></div>
        <div class="app-item" onclick="location.href='boss_key.html'"><span class="icon">💼</span><span class="label">Boss Key</span></div>
        
        <div class="app-item" onclick="launchGame('HexGL (3D)', 'games/HexGL-master/index.html')"><span class="icon">🏎️</span><span class="label">HexGL</span></div>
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
    const { data: users } = await sb.from('users').select('username, admin').order('username');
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
    if (!target) return alert("Select a user.");
    await sb.from('app_secrets').upsert({ name: 'injector_' + target, value: code }, { onConflict: 'name' });
    alert("Injector saved for " + target);
}

async function removeUserInjector() {
    const target = document.getElementById('injectTargetUser').value;
    if (!target) return;
    await sb.from('app_secrets').delete().eq('name', 'injector_' + target);
    document.getElementById('injectCodeBox').value = '';
    alert("Injector removed for " + target);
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
    alert("API Key saved.");
}

document.getElementById('tabLogin').onclick = () => { document.getElementById('paneLogin').style.display = 'block'; document.getElementById('paneSignup').style.display = 'none'; document.getElementById('tabLogin').classList.add('on'); document.getElementById('tabSignup').classList.remove('on'); };
document.getElementById('tabSignup').onclick = () => { document.getElementById('paneLogin').style.display = 'none'; document.getElementById('paneSignup').style.display = 'block'; document.getElementById('tabLogin').classList.remove('on'); document.getElementById('tabSignup').classList.add('on'); };

function loginSuccess(username, isAdmin) {
    document.getElementById('loginContainer').style.display = 'none';
    document.getElementById('dashboard').style.display = 'block';
    document.getElementById('userName').textContent = username;
    document.getElementById('roleBadge').textContent = isAdmin ? 'ADMIN' : 'USER';
    if (isAdmin) document.getElementById('adminPanelBtn').style.display = 'inline-block';
    renderApps(isAdmin);

    // MODIFIED: Show modal instead of browser confirm
    const session = JSON.parse(localStorage.getItem('cybervault_session') || 'null');
    if (session && window.isSecureContext) {
        if (!localStorage.getItem('cybervault_biometric_enabled')) {
            document.getElementById('faceIdSetupBtn').style.display = 'inline-block';

            // Trigger custom modal after 1 second
            setTimeout(() => {
                document.getElementById('faceIdModal').classList.add('active');
            }, 1000);
        }
    }
}

document.getElementById('loginBtn').onclick = async () => {
    const u = document.getElementById('loginUsername').value.trim();
    const p = document.getElementById('loginPassword').value;
    const { data } = await sb.from('users').select('*').eq('username', u).eq('password', p).maybeSingle();
    if (data) {
        currentUser = data;
        localStorage.setItem('cybervault_session', JSON.stringify({ username: data.username, isAdmin: data.admin === true, expires: Date.now() + 86400000 }));
        loginSuccess(data.username, data.admin === true);
    } else {
        document.getElementById('loginStatusHint').textContent = "Invalid login.";
    }
};

document.getElementById('signupBtn').onclick = async () => {
    const e = document.getElementById('signupEmail').value;
    const u = document.getElementById('signupUsername').value;
    const p = document.getElementById('signupPassword').value;
    await sb.from('users').insert({ email: e, username: u, password: p, admin: false });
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
        document.getElementById('loginUsername').value = session.username;
        if (window.isSecureContext && window.PublicKeyCredential) {
            const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
            if (available && localStorage.getItem('cybervault_biometric_enabled')) {
                faceIdBtn.style.display = 'block';
            }
        }
    }
});

function toast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('cv-show');
    setTimeout(() => t.classList.remove('cv-show'), 3000);
}