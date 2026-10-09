import { createClient } from "npm:@supabase/supabase-js@2";
const STAFF_HOOK = Deno.env.get("DISCORD_STAFF_WEBHOOK") ?? "";
const BANS_HOOK = Deno.env.get("DISCORD_BANS_WEBHOOK") ?? "";
const PUBLIC_HOOK = Deno.env.get("DISCORD_PUBLIC_WEBHOOK") ?? "";
const SECRET = Deno.env.get("WEBHOOK_SECRET") ?? "";

const db = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
);

type EventRow = {
    id: string;
    kind: string;
    target: string | null;
    detail: Record<string, unknown>;
    visibility: "staff" | "public";
    sent_at: string | null;
};

const LABELS: Record<string, string> = {
    signup: "New sign-up",
    approve: "Account approved",
    ban: "User banned",
    unban: "User unbanned",
    lockdown: "Lockdown changed",
    announcement: "Announcement",
    feedback: "New feedback",
};

function staffText(e: EventRow): string {
    const label = LABELS[e.kind] ?? e.kind;
    const who = e.target ? ` **${e.target}**` : "";
    const detailObj = e.detail ?? {};
    const details = Object.keys(detailObj).length
        ? `\n\`${JSON.stringify(detailObj).slice(0, 300)}\``
        : "";
    return `${label}${who}${details}`;
}

function banText(e: EventRow): string {
    const who = e.target ?? "someone";
    if (e.kind === "unban") {
        return `✅ **${who}** was unbanned.`;
    }
    const detailObj = e.detail ?? {};
    const reason = String(detailObj.reason ?? "No reason given").slice(0, 300);
    const until = detailObj.ban_until as string | null | undefined;
    const whenLine = until
        ? `🗓️ Unbans automatically: ${new Date(until).toUTCString()}`
        : `⛔ Permanent — a staff member must unban manually.`;
    return `🔨 **${who}** was banned\n📝 Reason: ${reason}\n${whenLine}`;
}

function publicText(e: EventRow): string | null {
    const detailObj = e.detail ?? {};
    if (e.kind === "announcement") {
        return `📢 ${String(detailObj.title ?? "Announcement").slice(0, 120)}`;
    }
    if (e.kind === "lockdown") {
        return detailObj.locked ? "🔒 Site is locked for maintenance." : "🔓 Site is open again.";
    }
    return null;
}

// Returns false if the URL is missing, so a required channel fails loudly instead of
// silently marking the event as sent. Optional channels are skipped before this is called.
async function post(url: string, content: string): Promise<boolean> {
    if (!url) return false;
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const res = await fetch(url, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                    content: content.slice(0, 1900),
                    allowed_mentions: { parse: [] },
                }),
            });
            if (res.status === 429 && attempt === 0) {
                const wait = Math.min(Number(res.headers.get("retry-after") ?? "1"), 5);
                await new Promise((r) => setTimeout(r, wait * 1000));
                continue;
            }
            return res.ok;
        } catch {
            return false;
        }
    }
    return false;
}

Deno.serve(async (req) => {
    // 1. Validate the shared secret
    if (!SECRET || req.headers.get("x-webhook-secret") !== SECRET) {
        return new Response("forbidden", { status: 403 });
    }

    // 2. Parse the payload
    let payload: { record?: EventRow };
    try {
        payload = await req.json();
    } catch {
        return new Response("bad request", { status: 400 });
    }
    const e = payload.record;
    if (!e?.id) return new Response("no record", { status: 400 });

    // 3. Claim the row first. The exact value written is kept so a failed send
    //    can only release its own claim, never a newer one.
    const claimStamp = new Date().toISOString();
    const { data: claimed, error: claimErr } = await db
        .from("events")
        .update({ sent_at: claimStamp })
        .eq("id", e.id)
        .is("sent_at", null)
        .select("id");

    if (claimErr) return new Response("db error", { status: 500 });
    if (!claimed || claimed.length === 0) return new Response("already sent", { status: 200 });

    // 4. Send to the primary channel (bans go to the bans channel, falling back to staff)
    const isBanEvent = e.kind === "ban" || e.kind === "unban";
    const primaryHook = isBanEvent ? (BANS_HOOK || STAFF_HOOK) : STAFF_HOOK;
    const primaryText = isBanEvent ? banText(e) : staffText(e);

    const primaryOk = await post(primaryHook, primaryText);

    // If the primary channel failed, release our own claim so a retry can send it
    if (!primaryOk) {
        await db.from("events").update({ sent_at: null }).eq("id", e.id).eq("sent_at", claimStamp);
        return new Response("discord primary failed", { status: 502 });
    }

    // 5. Optional public channel. A failure here is logged, not retried, to avoid double staff posts.
    if (e.visibility === "public" && PUBLIC_HOOK) {
        const line = publicText(e);
        if (line) {
            const publicOk = await post(PUBLIC_HOOK, line);
            if (!publicOk) {
                console.error(`[Warning] Public discord notification failed for event: ${e.id}`);
            }
        }
    }

    return new Response("sent", { status: 200 });
});