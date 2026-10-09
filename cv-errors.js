// cv-errors.js — sends browser errors and user feedback to Supabase.
// Load after the supabase-js script. Then, once your client exists:
//   CVErrors.install(sb);          // records uncaught errors (max 20 per page load)
//   CVErrors.mountFeedback(sb);    // adds a FEEDBACK button to the page
//
// Errors go to client_errors (admins read them, Discord does not get them).
// Feedback goes to feedback, and each new message is posted to the staff Discord channel.

(function (global) {
    var MAX_REPORTS = 20;
    var sent = 0;
    var seen = {};

    function report(sb, message, stack) {
        if (sent >= MAX_REPORTS) return;
        var key = String(message).slice(0, 200);
        if (seen[key]) return;
        seen[key] = true;
        sent++;
        sb.from('client_errors').insert({
            page: location.pathname.slice(0, 200),
            message: String(message).slice(0, 1000),
            stack: String(stack || '').slice(0, 4000)
        }).then(function () { }, function () { });
    }

    function install(sb) {
        window.addEventListener('error', function (e) {
            report(sb, e.message || 'Unknown error', e.error && e.error.stack);
        });
        window.addEventListener('unhandledrejection', function (e) {
            var r = e.reason || {};
            report(sb, r.message || String(r), r.stack);
        });
    }

    function mountFeedback(sb) {
        var css = 'background:#000;color:#00ff41;border:1px solid #00ff41;font-family:inherit;';
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'FEEDBACK';
        btn.style.cssText = 'position:fixed;bottom:16px;left:16px;z-index:9000;padding:8px 12px;cursor:pointer;' + css;

        var box = document.createElement('div');
        box.style.cssText = 'display:none;position:fixed;bottom:56px;left:16px;z-index:9000;width:min(320px,90vw);padding:12px;' + css;
        box.innerHTML =
            '<textarea rows="4" maxlength="2000" placeholder="Tell us what to fix or add" style="width:100%;background:#000;color:#00ff41;border:1px solid #00ff41;padding:8px;font:inherit;"></textarea>' +
            '<div style="margin-top:8px;display:flex;gap:8px;">' +
            '<button type="button" data-send style="flex:1;' + css + 'padding:6px;cursor:pointer;">SEND</button>' +
            '<button type="button" data-close style="flex:1;' + css + 'padding:6px;cursor:pointer;">CLOSE</button>' +
            '</div><div data-status style="margin-top:6px;font-size:12px;"></div>';

        var area = box.querySelector('textarea');
        var status = box.querySelector('[data-status]');

        btn.onclick = function () { box.style.display = box.style.display === 'none' ? 'block' : 'none'; };
        box.querySelector('[data-close]').onclick = function () { box.style.display = 'none'; };
        box.querySelector('[data-send]').onclick = function () {
            var text = area.value.trim();
            if (text.length < 3) { status.textContent = 'Write a little more, please.'; return; }
            status.textContent = 'Sending…';
            sb.from('feedback').insert({ message: text, page: location.pathname.slice(0, 200) }).then(function (res) {
                if (res.error) { status.textContent = 'Could not send. Try again later.'; return; }
                area.value = '';
                status.textContent = 'Thank you. Your feedback was sent.';
            });
        };

        document.body.appendChild(btn);
        document.body.appendChild(box);
    }

    global.CVErrors = { install: install, mountFeedback: mountFeedback };
})(window);