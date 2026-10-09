// cv-auth.js v2 — username login, email signup, Google + Discord OAuth, role helpers.
// Load AFTER supabase-js.  Then:  const sb = supabase.createClient(URL, KEY);  const auth = CVAuth(sb);
(function (global) {
    var USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
    var MIN_PASSWORD = 8;
    var OWNER_USERNAME = 'yassinyassinfree';

    function CVAuth(sb) {
        var siteUrl = function () {
            return location.origin + location.pathname.replace(/[^/]*$/, '');
        };

        async function getAuthUser() {
            var r = await sb.auth.getUser();
            return (r && r.data && r.data.user) || null;
        }

        async function getProfile() {
            var u = await getAuthUser();
            if (!u) return null;
            var r = await sb.from('profiles').select('*').eq('id', u.id).maybeSingle();
            if (r.error) throw r.error;
            return r.data;
        }

        async function usernameExists(username) {
            var r = await sb.from('profiles').select('id').ilike('username', username).maybeSingle();
            return !!(r && r.data);
        }

        async function lookupEmailByUsername(username) {
            var r = await sb.from('profiles').select('email').ilike('username', username).maybeSingle();
            return (r && r.data && r.data.email) || null;
        }

        // Sign up with email + username + password. Profile row auto-created by DB trigger.
        async function signUp(email, password, username) {
            email = String(email || '').trim().toLowerCase();
            username = String(username || '').trim();
            if (!USERNAME_RE.test(username))
                throw new Error('Username must be 3-20 characters: letters, numbers or _');
            if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
                throw new Error('Enter a valid email address');
            if (!password || password.length < MIN_PASSWORD)
                throw new Error('Password must be at least ' + MIN_PASSWORD + ' characters');
            if (await usernameExists(username))
                throw new Error('That username is already taken');

            var r = await sb.auth.signUp({
                email: email,
                password: password,
                options: {
                    data: { username: username },
                    emailRedirectTo: siteUrl() + 'index.html?confirmed=1'
                }
            });
            if (r.error) throw r.error;
            return { needsEmailConfirm: !r.data.session };
        }

        // Login with username + password. We look up the email behind the username.
        async function signIn(username, password) {
            username = String(username || '').trim();
            if (!username || !password) throw new Error('Enter username and password');
            var email = await lookupEmailByUsername(username);
            if (!email) throw new Error('Username or password is wrong');
            var r = await sb.auth.signInWithPassword({ email: email, password: password });
            if (r.error) throw new Error('Username or password is wrong');
            return r.data.user;
        }

        async function signInWithProvider(provider) {
            var r = await sb.auth.signInWithOAuth({
                provider: provider,
                options: { redirectTo: siteUrl() + 'index.html?oauth=1' }
            });
            if (r.error) throw r.error;
        }

        async function signOut() { await sb.auth.signOut(); }

        async function sendPasswordReset(email) {
            await sb.auth.resetPasswordForEmail(email, {
                redirectTo: siteUrl() + 'reset-password.html'
            });
            return 'If that email has an account, a reset link is on its way.';
        }

        // Called after the OAuth redirect lands back on index.html?oauth=1
        async function completeOAuth() {
            var u = await getAuthUser();
            if (!u) return null;
            var p = await getProfile();
            if (!p) {
                var fallback = (u.email || 'user').split('@')[0]
                    .replace(/[^A-Za-z0-9_]/g, '').slice(0, 20) || ('user' + Date.now().toString(36));
                var ins = await sb.from('profiles').insert({
                    id: u.id, username: fallback, email: u.email,
                    role: fallback.toLowerCase() === OWNER_USERNAME ? 'owner' : 'user',
                    approved: true, username_claimed: false
                }).select().single();
                if (ins.error) throw ins.error;
                p = ins.data;
            }
            if (p && p.username_claimed === false) {
                var pick = prompt('Choose your username (3-20 letters, numbers or _):', p.username);
                if (pick && USERNAME_RE.test(pick) && !(await usernameExists(pick))) {
                    var upd = await sb.from('profiles')
                        .update({ username: pick, username_claimed: true }).eq('id', u.id);
                    if (!upd.error) p.username = pick;
                } else if (pick) {
                    alert('"' + pick + '" is not available or invalid. Keeping "' + p.username + '" — you can change it later in Settings.');
                }
            }
            return p;
        }

        var isOwner = function (p) { return !!p && p.role === 'owner'; };
        var isAdmin = function (p) { return !!p && (p.role === 'admin' || p.role === 'owner'); };
        var isAdvertiser = function (p) { return !!p && p.role === 'advertiser'; };
        var canModerate = function (p) { return isAdmin(p); };

        return {
            USERNAME_RE: USERNAME_RE, MIN_PASSWORD: MIN_PASSWORD, OWNER_USERNAME: OWNER_USERNAME,
            signUp: signUp, signIn: signIn, signOut: signOut,
            signInWithProvider: signInWithProvider,
            sendPasswordReset: sendPasswordReset,
            getProfile: getProfile, getAuthUser: getAuthUser,
            completeOAuth: completeOAuth, usernameExists: usernameExists,
            isOwner: isOwner, isAdmin: isAdmin,
            isAdvertiser: isAdvertiser, canModerate: canModerate
        };
    }

    global.CVAuth = CVAuth;
})(window);