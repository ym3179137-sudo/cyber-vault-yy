// cv-theme.js — 10 themes, live switch, saved per-user on Supabase profiles.theme_key
(function (global) {
    var THEMES = {
        matrix: { label: 'Matrix', colors: { bg: '#020805', panel: '#0a120e', text: '#00ff41', accent: '#00e5ff', danger: '#ff003c', muted: '#007a1f', border: '#0d3d1f', glow: 'rgba(0,255,65,.40)', scan: 0.15 } },
        cyan: { label: 'Cyan Grid', colors: { bg: '#020a0d', panel: '#041218', text: '#00f5ff', accent: '#5eead4', danger: '#ff5577', muted: '#0e6a7a', border: '#0d3d4f', glow: 'rgba(0,245,255,.35)', scan: 0.14 } },
        amber: { label: 'Amber CRT', colors: { bg: '#0d0803', panel: '#140f05', text: '#ffb000', accent: '#ffd27a', danger: '#ff5a1f', muted: '#7a5300', border: '#3d2a0d', glow: 'rgba(255,176,0,.35)', scan: 0.16 } },
        blood: { label: 'Blood', colors: { bg: '#0a0203', panel: '#130306', text: '#ff3355', accent: '#ff7788', danger: '#ffcc00', muted: '#7a1f2c', border: '#3d0d17', glow: 'rgba(255,51,85,.40)', scan: 0.14 } },
        purple: { label: 'Void Purple', colors: { bg: '#07020d', panel: '#100518', text: '#c084fc', accent: '#f0abfc', danger: '#ff4499', muted: '#5b2a7a', border: '#2d0d3d', glow: 'rgba(192,132,252,.40)', scan: 0.15 } },
        sunset: { label: 'Sunset', colors: { bg: '#100610', panel: '#1a0a1a', text: '#ff8ab8', accent: '#ffd27a', danger: '#ff4477', muted: '#7a2a5a', border: '#3d0d2d', glow: 'rgba(255,138,184,.40)', scan: 0.14 } },
        ice: { label: 'Ice', colors: { bg: '#050b12', panel: '#08151f', text: '#8be9fd', accent: '#bd93f9', danger: '#ff79c6', muted: '#3a5a7a', border: '#0d2d4f', glow: 'rgba(139,233,253,.40)', scan: 0.10 } },
        paper: { label: 'Paper', colors: { bg: '#f3e6c8', panel: '#faf1dc', text: '#1a140c', accent: '#0b3d1c', danger: '#8b1e1e', muted: '#7a6a4a', border: '#c9b48a', glow: 'rgba(11,61,28,.15)', scan: 0.00 } },
        ghost: { label: 'Ghost', colors: { bg: '#0c0c0c', panel: '#161616', text: '#e0e0e0', accent: '#a0a0a0', danger: '#ff5566', muted: '#666666', border: '#2a2a2a', glow: 'rgba(224,224,224,.15)', scan: 0.00 } },
        toxic: { label: 'Toxic', colors: { bg: '#040a02', panel: '#0a1206', text: '#aaff00', accent: '#ff00ff', danger: '#ff0044', muted: '#4a6a1f', border: '#1a3d0d', glow: 'rgba(170,255,0,.40)', scan: 0.16 } }
    };

    var STORE = 'cv_theme';

    function buildOverride(name) {
        var t = THEMES[name]; if (!t) return '';
        var c = t.colors;
        return [
            'html, body, .container { background:' + c.bg + ' !important; color:' + c.text + ' !important; }',
            '.panel, .login-card, .modal-box, .panel-content, .navbar, .widget, .settings-section {',
            '  background:' + c.panel + ' !important;',
            '  border-color:' + c.border + ' !important;',
            '  color:' + c.text + ' !important;',
            '  box-shadow:0 0 30px ' + c.glow + ' !important;',
            '}',
            'h1, h2, h3, h4, .brand, .logo, .boot-logo, .app-item .label, #userName, .widget-clock {',
            '  color:' + c.text + ' !important; text-shadow:0 0 12px ' + c.glow + ' !important;',
            '}',
            'input, textarea, select { background:' + c.bg + ' !important; border-color:' + c.border + ' !important; color:' + c.text + ' !important; }',
            'input:focus, textarea:focus, select:focus { border-color:' + c.text + ' !important; box-shadow:0 0 12px ' + c.glow + ' !important; }',
            '.btn { background:' + c.text + ' !important; color:' + c.bg + ' !important; border-color:' + c.text + ' !important; box-shadow:0 0 14px ' + c.glow + ' !important; }',
            '.btn-ghost, .btn-sm.btn-ghost, .theme-btn, .notif-btn, .offline-pill { background:transparent !important; color:' + c.text + ' !important; border-color:' + c.text + ' !important; }',
            '.btn-logout { color:' + c.danger + ' !important; border-color:' + c.danger + ' !important; background:transparent !important; }',
            '.app-item { background:linear-gradient(180deg,' + c.panel + ' 0%,' + c.bg + ' 100%) !important; border-color:' + c.border + ' !important; color:' + c.text + ' !important; box-shadow:0 0 12px ' + c.glow + ' !important; }',
            '.app-item:hover { border-color:' + c.text + ' !important; box-shadow:0 0 20px ' + c.glow + ' !important; }',
            '.app-item.folder-app { border-color:' + c.accent + ' !important; }',
            '.role-badge { color:' + c.text + ' !important; border-color:' + c.border + ' !important; }',
            '.role-badge.owner { color:' + c.accent + ' !important; border-color:' + c.accent + ' !important; background:transparent !important; }',
            '.role-badge.admin { color:' + c.danger + ' !important; border-color:' + c.danger + ' !important; }',
            '.scanlines { opacity:' + c.scan + ' !important; }',
            'a, a.back, .back-home, .cv-nav-btn { color:' + c.accent + ' !important; }',
            '.admin-user-row { border-color:' + c.border + ' !important; color:' + c.text + ' !important; }',
            '.admin-actions button { background:' + c.panel + ' !important; color:' + c.text + ' !important; border-color:' + c.border + ' !important; }',
            '.notif-panel { background:' + c.panel + ' !important; border-color:' + c.border + ' !important; }',
            '.notif-item { border-color:' + c.border + ' !important; }',
            '#toast { background:' + c.panel + ' !important; color:' + c.text + ' !important; border-color:' + c.text + ' !important; }',
            '#toast.error { color:' + c.danger + ' !important; border-color:' + c.danger + ' !important; }',
            '.feat-row, .app-toggle-row, .custom-app-card { border-color:' + c.border + ' !important; }',
            '.toggle-sw { border-color:' + c.border + ' !important; background:#111 !important; }',
            '.toggle-sw.on { background:' + c.text + ' !important; border-color:' + c.text + ' !important; }',
            '.widget h4, .text-muted, .muted, .widget-quote { color:' + c.muted + ' !important; }',
            '.cv-navbar { background:' + c.panel + ' !important; color:' + c.text + ' !important; border-color:' + c.border + ' !important; }',
            '.glass, .card, .story, .sheet, .match, .sound-row, .codebox { background:' + c.panel + ' !important; color:' + c.text + ' !important; border-color:' + c.border + ' !important; }',
            '.tab { color:' + c.text + ' !important; border-color:' + c.border + ' !important; background:transparent !important; }',
            '.tab.on { background:' + c.text + ' !important; color:' + c.bg + ' !important; }',
            '.status-bar { background:linear-gradient(90deg,' + c.text + ',' + c.accent + ',' + c.text + ') !important; }',
            '.hex-ticker { color:' + c.muted + ' !important; }',
            '.progress, .cv-voice { border-color:' + c.border + ' !important; }',
            '.cv-voice-play { border-color:' + c.text + ' !important; color:' + c.text + ' !important; }',
            /* paper needs a bit more contrast so text stays readable */
            (name === 'paper' ? '.btn { color:#f3e6c8 !important; } .app-item .label { color:#1a140c !important; text-shadow:none !important; }' : ''),
            (name === 'ghost' ? '.btn { color:#0c0c0c !important; }' : '')
        ].join('\n');
    }

    function apply(name) {
        if (!THEMES[name]) name = 'matrix';
        document.documentElement.setAttribute('data-theme', name);
        var c = THEMES[name].colors, r = document.documentElement.style;
        r.setProperty('--cv-bg', c.bg); r.setProperty('--cv-panel', c.panel);
        r.setProperty('--cv-text', c.text); r.setProperty('--cv-accent', c.accent);
        r.setProperty('--cv-danger', c.danger); r.setProperty('--cv-muted', c.muted);
        r.setProperty('--cv-border', c.border);
        var style = document.getElementById('cv-theme-override');
        if (!style) { style = document.createElement('style'); style.id = 'cv-theme-override'; document.head.appendChild(style); }
        style.textContent = buildOverride(name);
        try { localStorage.setItem(STORE, name); } catch (e) { }
        // tell the rest of the page (dashboard picker highlight etc)
        try { window.dispatchEvent(new CustomEvent('cv-theme-change', { detail: { name: name } })); } catch (e) { }
    }

    function current() {
        try { return localStorage.getItem(STORE) || 'matrix'; } catch (e) { return 'matrix'; }
    }

    async function applyAndSave(sb, name, userId) {
        apply(name);
        if (sb && userId) {
            try { await sb.from('profiles').update({ theme_key: name }).eq('id', userId); } catch (e) { }
        }
    }

    // Called once on login. Local storage is applied instantly; the DB value (if any) wins.
    async function loadForUser(sb, userId) {
        apply(current());
        if (sb && userId) {
            try {
                var r = await sb.from('profiles').select('theme_key').eq('id', userId).maybeSingle();
                if (r.data && r.data.theme_key && THEMES[r.data.theme_key]) apply(r.data.theme_key);
            } catch (e) { }
        }
    }

    function mountPicker(el, onPick) {
        if (!el) return;
        el.innerHTML = '';
        Object.keys(THEMES).forEach(function (k) {
            var t = THEMES[k];
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'btn btn-sm';
            b.dataset.theme = k;
            b.style.cssText =
                'min-width:118px; padding:10px 12px; margin:4px; border-color:' + t.colors.text +
                '; color:' + t.colors.text + '; background:' + t.colors.bg + '; font-weight:700; letter-spacing:1px;';
            b.textContent = t.label.toUpperCase();
            b.onclick = function () { apply(k); if (onPick) onPick(k); };
            el.appendChild(b);
        });
    }

    global.CVTheme = {
        THEMES: THEMES, apply: apply, applyAndSave: applyAndSave,
        loadForUser: loadForUser, mountPicker: mountPicker, current: current
    };

    // Apply the local theme instantly on script load (before paint)
    apply(current());
})(window);