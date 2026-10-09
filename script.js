// ── Supabase Config ──
const SUPABASE_URL = 'https://xmfownefhcqwmsxyzhfb.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhtZm93bmVmaGNxd21zeHl6aGZiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA4MzY1NTMsImV4cCI6MjA4NjQxMjU1M30.oL8By7ee4UFJVNgzHY2qpPSjiO0ncbSFYewj72xs1eI';
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ── Toast ──
let toastTimeout;
export function toast(msg, isError = false) {
    let el = document.getElementById('toast');
    if (!el) {
        el = document.createElement('div');
        el.id = 'toast';
        document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = isError ? 'error' : '';
    el.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => el.classList.remove('show'), 3000);
}

// ── Auth ──
export async function getCurrentUser() {
    const { data: { user } } = await sb.auth.getUser();
    return user;
}
export async function logout() {
    await sb.auth.signOut();
    window.location.href = 'index.html';
}

// ── Database ──
export async function getRows(table, orderBy = 'created_at', ascending = false) {
    const { data, error } = await sb.from(table).select('*').order(orderBy, { ascending });
    if (error) throw error;
    return data;
}
export async function addRow(table, row) {
    const { data, error } = await sb.from(table).insert(row).select();
    if (error) throw error;
    return data[0];
}
export async function deleteRow(table, id) {
    const { error } = await sb.from(table).delete().eq('id', id);
    if (error) throw error;
}
export async function updateRow(table, id, updates) {
    const { data, error } = await sb.from(table).update(updates).eq('id', id).select();
    if (error) throw error;
    return data[0];
}

// ── Require auth ──
export async function requireAuth() {
    const user = await getCurrentUser();
    if (!user) window.location.href = 'index.html';
    return user;
}

// ── Load user info ──
export async function loadUserInfo() {
    const user = await getCurrentUser();
    if (user) {
        document.querySelectorAll('.user-name').forEach(el => el.textContent = user.user_metadata?.username || user.email);
        const { data } = await sb.from('users').select('admin').eq('id', user.id).single();
        if (data?.admin) {
            document.querySelectorAll('.admin-badge').forEach(el => el.classList.remove('hidden'));
        }
    }
}