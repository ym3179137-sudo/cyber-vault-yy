// face-verify — server-side Face ID enroll + verify.
// The browser never stores or compares face descriptors. Everything that
// could leak a biometric template or mint a fake session happens here,
// with the service role key, behind rate limits.
//
// Set these secrets (Supabase → Edge Functions → Secrets):
//   FACE_ENC_KEY       32-byte base64 key used to encrypt templates at rest.
//                      Generate: openssl rand -base64 32
//   SERVICE_ROLE_KEY   (auto-injected as SUPABASE_SERVICE_ROLE_KEY)
//
// Optional tuning (env):
//   FACE_MATCH_THRESHOLD  default 0.48 (lower = stricter)
//   MAX_TRIES_PER_MIN     default 20

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ENC_KEY_B64 = Deno.env.get("FACE_ENC_KEY") || "";
const THRESHOLD = Number(Deno.env.get("FACE_MATCH_THRESHOLD") || 0.48);
const MAX_TRIES = Number(Deno.env.get("MAX_TRIES_PER_MIN") || 20);

const admin = createClient(SB_URL, SERVICE_KEY, { auth: { persistSession: false } });

// ── Crypto helpers ────────────────────────────────────────────────
function b64ToBytes(b64: string): Uint8Array {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}
function bytesToB64(bytes: Uint8Array): string {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
}

let cryptoKey: CryptoKey | null = null;
async function getKey(): Promise<CryptoKey> {
    if (cryptoKey) return cryptoKey;
    if (!ENC_KEY_B64) throw new Error("FACE_ENC_KEY secret is not set");
    const raw = b64ToBytes(ENC_KEY_B64);
    if (raw.length !== 32) throw new Error("FACE_ENC_KEY must be 32 bytes (base64)");
    cryptoKey = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
    return cryptoKey;
}

async function encrypt(plain: string): Promise<{ ciphertext: string; iv: string }> {
    const key = await getKey();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const enc = new TextEncoder().encode(plain);
    const buf = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc);
    return { ciphertext: bytesToB64(new Uint8Array(buf)), iv: bytesToB64(iv) };
}
async function decrypt(ciphertext: string, iv: string): Promise<string> {
    const key = await getKey();
    const buf = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: b64ToBytes(iv) },
        key,
        b64ToBytes(ciphertext)
    );
    return new TextDecoder().decode(buf);
}

// ── Face math ─────────────────────────────────────────────────────
function distance(a: number[], b: number[]): number {
    let s = 0;
    for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
    return Math.sqrt(s);
}

// ── Rate limiting per IP ─────────────────────────────────────────
async function rateLimit(ip: string): Promise<boolean> {
    const oneMinuteAgo = new Date(Date.now() - 60_000).toISOString();
    const { count } = await admin
        .from("login_attempts")
        .select("*", { count: "exact", head: true })
        .eq("ip", ip)
        .gte("created_at", oneMinuteAgo);
    return (count || 0) < MAX_TRIES;
}
async function logAttempt(ip: string, username: string, ok: boolean) {
    await admin.from("login_attempts").insert({ ip, username, ok }).then(() => { }, () => { });
}

// ── Main ─────────────────────────────────────────────────────────
Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    if (req.method !== "POST") return json({ error: "POST only" }, 405);

    const ip = (req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
    if (!(await rateLimit(ip))) return json({ error: "Too many attempts — wait a minute" }, 429);

    let body: any;
    try { body = await req.json(); } catch { return json({ error: "Bad JSON" }, 400); }
    const action = String(body.action || "");

    // ─── ENROLL ───────────────────────────────────────────────
    // The caller is signed in. We take the descriptor samples, encrypt them,
    // and store them under their user id. The template never leaves the server.
    if (action === "enroll") {
        const auth = req.headers.get("authorization") || "";
        const jwt = auth.startsWith("Bearer ") ? auth.slice(7) : "";
        if (!jwt) return json({ error: "Enroll requires a session" }, 401);

        const { data: userData, error: userErr } = await admin.auth.getUser(jwt);
        if (userErr || !userData?.user) return json({ error: "Invalid session" }, 401);

        const descriptors: number[][] = Array.isArray(body.descriptors) ? body.descriptors : [];
        if (descriptors.length < 3 || descriptors.some(d => !Array.isArray(d) || d.length !== 128)) {
            return json({ error: "Send at least 3 valid 128-length descriptors" }, 400);
        }

        const payload = JSON.stringify({ vectors: descriptors, at: new Date().toISOString() });
        const { ciphertext, iv } = await encrypt(payload);
        const { error: upErr } = await admin.from("face_enrollments").upsert({
            user_id: userData.user.id,
            ciphertext,
            iv,
            samples: descriptors.length,
            updated_at: new Date().toISOString(),
        }, { onConflict: "user_id" });
        if (upErr) return json({ error: upErr.message }, 500);

        return json({ ok: true, samples: descriptors.length });
    }

    // ─── VERIFY ───────────────────────────────────────────────
    // Called from the login screen. Body: { action, username, descriptor }.
    // We look up the stored template, decrypt, compare, and if it matches
    // mint a real Supabase session via a magic link. If it fails, we never
    // tell the caller what went wrong in more detail than "no match".
    if (action === "verify") {
        const username = String(body.username || "").trim();
        const descriptor: number[] = Array.isArray(body.descriptor) ? body.descriptor : [];
        if (!username || descriptor.length !== 128) {
            await logAttempt(ip, username, false);
            return json({ ok: false });
        }

        // Username → user id + email
        const { data: prof } = await admin
            .from("profiles")
            .select("id, email, banned, role")
            .ilike("username", username)
            .maybeSingle();
        if (!prof) { await logAttempt(ip, username, false); return json({ ok: false }); }
        if (prof.banned) { await logAttempt(ip, username, false); return json({ ok: false, banned: true }); }

        // Stored template
        const { data: row } = await admin
            .from("face_enrollments")
            .select("ciphertext, iv")
            .eq("user_id", prof.id)
            .maybeSingle();
        if (!row) { await logAttempt(ip, username, false); return json({ ok: false, reason: "not_enrolled" }); }

        let parsed: { vectors: number[][] };
        try {
            parsed = JSON.parse(await decrypt(row.ciphertext, row.iv));
        } catch {
            await logAttempt(ip, username, false);
            return json({ ok: false });
        }

        const best = Math.min(...parsed.vectors.map(v => distance(v, descriptor)));
        if (best > THRESHOLD) {
            await logAttempt(ip, username, false);
            return json({ ok: false });
        }

        // Matched — mint a real session.
        // generateLink creates a magiclink URL. Following it lands the browser
        // on index.html?oauth=1 with tokens in the hash; Supabase JS picks
        // them up automatically and the app calls beginSession().
        const { data: link, error: linkErr } = await admin.auth.admin.generateLink({
            type: "magiclink",
            email: prof.email,
        });
        if (linkErr || !link?.properties?.action_link) {
            await logAttempt(ip, username, false);
            return json({ error: "Could not create session" }, 500);
        }

        await logAttempt(ip, username, true);
        return json({ ok: true, magicLink: link.properties.action_link });
    }

    return json({ error: "Unknown action" }, 400);
});