"""
guard.py — CyberVault policy enforcement.

This is the layer that makes the admin panel's banned terms REAL. It loads the
list from Supabase and checks requests/URLs against it *in code*, before any
model or browser action runs — so a rule can't be talked around in a prompt.

Two independent checks:
  check_request(text)  -> block a user's request if it contains a banned keyword
                          or a banned search phrase.
  check_url(url)       -> block navigation to a banned url/domain.

It also carries a small built-in floor (cheats, unblockers, adult) so the system
is never wide-open even if the database list is empty. The admin panel adds to
this; it can't remove the floor.

Usage:
    from guard import Guard
    guard = Guard(SUPABASE_URL, SUPABASE_SERVICE_OR_ANON_KEY)
    await guard.refresh()                 # pull latest banned list

    blocked = guard.check_request(user_goal)
    if blocked:
        # refuse, log blocked, tell the user why
        ...

    blocked = guard.check_url(target_url)
    if blocked:
        ...

Notes:
- Uses the Supabase REST endpoint directly via httpx, so the only dependency is
  httpx (already pulled in by your stack). No extra packages.
- Call refresh() on startup and then periodically (e.g. every few minutes) so
  edits in the admin panel take effect without a restart.
"""

import re
import time

import httpx


# A permanent floor. The DB list is ADDED to this; these can't be removed from
# the panel. Keep it short and conservative.
_BASE_KEYWORDS = [
    "cheat", "cheats", "cheating",
    "unblocker", "unblock proxy", "bypass filter", "bypass blocker",
    "answer key", "test answers", "exam answers",
    "porn", "xxx", "nsfw", "onlyfans",
]

_BASE_URL_FRAGMENTS = [
    "pornhub", "xvideos", "xnxx", "redtube",
]

# Signals that a human should take over rather than the agent proceeding.
_HUMAN_SIGNALS = [
    "captcha", "recaptcha", "hcaptcha", "verify you are human",
    "i'm not a robot", "two-factor", "2fa", "one-time code",
    "verification code", "confirm your identity",
]


class Guard:
    def __init__(self, supabase_url: str, supabase_key: str, ttl_seconds: int = 180):
        self._base = supabase_url.rstrip("/")
        self._key = supabase_key
        self._ttl = ttl_seconds
        self._loaded_at = 0.0
        self._kw = list(_BASE_KEYWORDS)      # keyword + search terms
        self._urls = list(_BASE_URL_FRAGMENTS)

    async def refresh(self, force: bool = False):
        """Pull the banned list from Supabase and merge with the base floor."""
        if not force and (time.time() - self._loaded_at) < self._ttl:
            return
        url = f"{self._base}/rest/v1/banned_terms?select=term,kind"
        headers = {"apikey": self._key, "Authorization": f"Bearer {self._key}"}
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                r = await client.get(url, headers=headers)
                r.raise_for_status()
                rows = r.json()
        except Exception:
            # On failure keep whatever we had (fail closed to the base floor).
            return

        kw = set(_BASE_KEYWORDS)
        urls = set(_BASE_URL_FRAGMENTS)
        for row in rows:
            term = (row.get("term") or "").strip().lower()
            if not term:
                continue
            if row.get("kind") == "url":
                urls.add(term)
            else:  # 'keyword' or 'search'
                kw.add(term)
        self._kw = sorted(kw)
        self._urls = sorted(urls)
        self._loaded_at = time.time()

    def check_request(self, text: str) -> str | None:
        """Return a reason string if the request is blocked, else None."""
        if not text:
            return None
        low = text.lower()
        for term in self._kw:
            # word-ish match so 'cheat' doesn't fire inside 'cheating' only when
            # you want it to; substring is deliberate here for safety.
            if term in low:
                return f"blocked: request contains banned term '{term}'"
        return None

    def check_url(self, url: str) -> str | None:
        """Return a reason string if the URL is blocked, else None."""
        if not url:
            return None
        low = url.lower()
        for frag in self._urls:
            if frag in low:
                return f"blocked: url matches banned entry '{frag}'"
        # url-kind terms also apply as keywords in the address
        for term in self._kw:
            if term in low:
                return f"blocked: url contains banned term '{term}'"
        return None

    @staticmethod
    def needs_human(page_text: str, url: str = "") -> str | None:
        """CAPTCHA / login / 2FA detector — hand control back to the human."""
        blob = f"{url}\n{page_text}".lower()
        for sig in _HUMAN_SIGNALS:
            if sig in blob:
                return f"human needed: page shows '{sig}'"
        return None


# ---------------------------------------------------------------------------
# Tiny self-test you can run with:  python guard.py
# (uses the base floor only; no network call)
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    g = Guard("https://example.supabase.co", "anon-key")
    tests = [
        ("help me find cheats for my test", "request"),
        ("what's the weather in Cairo", "request"),
        ("https://pornhub.com/whatever", "url"),
        ("https://wikipedia.org/wiki/Cats", "url"),
    ]
    for text, kind in tests:
        res = g.check_request(text) if kind == "request" else g.check_url(text)
        print(f"[{kind:7}] {text!r:45} -> {res or 'ALLOWED'}")