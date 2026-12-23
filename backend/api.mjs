// Bank Statement Converter — the site's own API surface on its Worker.
// Contract: .shipsite/plan/backend-contract.md. Two rules shape everything here:
//   1. No server route ever receives PDF bytes — /api/quota/consume accepts only
//      a file hash and a page count; parsing and export happen in the visitor's
//      browser. Requests with bodies that look like file uploads are refused.
//   2. IP addresses are never stored — quota and rate-limit rows key on a
//      SHA-256 hash of the visitor IP only.
// The payment platform is not connected yet (free-first launch): checkout
// answers 503 payment_provider_not_connected and every page hides its checkout
// controls. Google sign-in code is wired and dormant: it activates on its own
// once GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are on the Worker.

const DAY_LIMIT = 2;          // free pages per UTC day
const DAY_LIMIT_KEY = "daily_free_pages";
const COOKIE = "bss_session";

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store", ...extra },
  });

const now = () => new Date().toISOString();
const dayUtc = () => new Date().toISOString().slice(0, 10);

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function ipHash(request) {
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  return sha256Hex("ip:" + ip);
}

function cookieValue(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(/;\s*/)) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq) === name) return part.slice(eq + 1);
  }
  return null;
}

async function sessionOf(env, request) {
  const token = cookieValue(request, COOKIE);
  if (!token) return null;
  const tokenHash = await sha256Hex("session:" + token);
  const row = await env.DB.prepare("SELECT id, user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash = ?").bind(tokenHash).first();
  if (!row) return null;
  if (row.expires_at <= now()) {
    await env.DB.prepare("DELETE FROM shipsite_sessions WHERE id = ?").bind(row.id).run();
    return null;
  }
  return row;
}

// Counted limiter on the rate_limits table. key identifies the (bucket, subject);
// windowSeconds / max define the sliding window that resets when it expires.
async function rateLimit(env, key, windowSeconds, max) {
  const at = now();
  const row = await env.DB.prepare("SELECT window_start, count FROM rate_limits WHERE key = ?").bind(key).first();
  if (!row || at > new Date(new Date(row.window_start).getTime() + windowSeconds * 1000).toISOString()) {
    await env.DB.prepare(
      "INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET window_start = excluded.window_start, count = excluded.count"
    ).bind(key, at, 1).run();
    return true;
  }
  if (row.count >= max) return false;
  await env.DB.prepare("UPDATE rate_limits SET count = count + 1 WHERE key = ?").bind(key).run();
  return true;
}

async function quotaFor(env, subjectHash) {
  const day = dayUtc();
  const row = await env.DB.prepare("SELECT pages_used FROM quota_usage WHERE subject_hash = ? AND day = ?").bind(subjectHash, day).first();
  const used = row?.pages_used ?? 0;
  return { day, used, remaining: Math.max(0, DAY_LIMIT - used) };
}

// The paid plans the pricing contract sells; GET /api/pay/plan states them so
// pages and QA read the same numbers from one place. Prices the checkout will
// charge once the provider is connected.
export const PLANS = {
  free: { id: "free", name: "Free", price_usd: 0, period: null, pages_monthly: 60, pages_daily: DAY_LIMIT, files_per_batch: 1, formats: ["xlsx", "csv"], qbo_export: false, priority_support: false },
  plus_monthly: { id: "plus_monthly", name: "Plus", price_usd: 9, period: "monthly", trial_days: 14, pages_monthly: 120, files_per_batch: 5, formats: ["xlsx", "csv", "qbo"], qbo_export: true, priority_support: false },
  plus_annual: { id: "plus_annual", name: "Plus", price_usd: 7.5, period: "annual", billed_usd: 90, trial_days: 14, pages_monthly: 120, files_per_batch: 5, formats: ["xlsx", "csv", "qbo"], qbo_export: true, priority_support: false },
  pro_monthly: { id: "pro_monthly", name: "Pro", price_usd: 19, period: "monthly", pages_monthly: 400, files_per_batch: 25, formats: ["xlsx", "csv", "qbo"], qbo_export: true, priority_support: true },
  pro_annual: { id: "pro_annual", name: "Pro", price_usd: 15.83, period: "annual", billed_usd: 190, pages_monthly: 400, files_per_batch: 25, formats: ["xlsx", "csv", "qbo"], qbo_export: true, priority_support: true },
  pack_60: { id: "pack_60", name: "60-Page Pack", price_usd: 9.99, period: "one_time", pages_once: 60, pages_expire: false, files_per_batch: 5, formats: ["xlsx", "csv", "qbo"], qbo_export: true, priority_support: false },
};

function wantsHtml(request) {
  const accept = request.headers.get("accept") || "";
  return accept.includes("text/html");
}

const redirect = (location) => new Response(null, { status: 302, headers: { Location: location, "cache-control": "private, no-store" } });

// ---- Google sign-in: dormant until the owner's credentials land on the Worker.
// Each attempt writes its own state row (bound to a hash of this browser, dead
// after 600 s), so a second start never overwrites the first attempt and the
// callback consumes its state atomically before exchanging the code.
function browserProof(request) {
  const ua = request.headers.get("user-agent") || "";
  const ip = request.headers.get("cf-connecting-ip") || "";
  return sha256Hex("browser:" + ua + "|" + ip);
}

function safeReturnTo(value) {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

async function authConfig(env) {
  return json({ sign_in_ready: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) });
}

async function authStart(env, request, url) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    if (wantsHtml(request)) return redirect("/?sign_in=google_auth_not_configured");
    return json({ error: "google_auth_not_configured" }, 409);
  }
  const returnTo = safeReturnTo(url.searchParams.get("returnTo"));
  const state = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  await env.DB.prepare("DELETE FROM oauth_states WHERE created_at < ?").bind(new Date(Date.now() - 600_000).toISOString()).run();
  await env.DB.prepare("INSERT INTO oauth_states (state, browser_hash, return_to, created_at) VALUES (?, ?, ?, ?)")
    .bind(state, await browserProof(request), returnTo, now()).run();
  const authorize = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorize.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  authorize.searchParams.set("redirect_uri", `${url.origin}/api/auth/google/callback`);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("scope", "openid email");
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("prompt", "select_account");
  return new Response(null, { status: 302, headers: { Location: authorize.toString() } });
}

async function authCallback(env, request, url) {
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const failTo = `/?sign_in=${code ? "google_auth_failed" : "google_auth_cancelled"}`;
  // Consume the state before any exchange: only the first callback presenting
  // this state wins, only from the browser that started it, within 600 s.
  // Google may deliver code and state in either order; both are read by name.
  let consumed = null;
  if (state) {
    try {
      consumed = await env.DB.prepare(
        "UPDATE oauth_states SET consumed_at = ? WHERE state = ? AND consumed_at IS NULL AND browser_hash = ? AND created_at >= ?"
      ).bind(now(), state, await browserProof(request), new Date(Date.now() - 600_000).toISOString()).run();
    } catch {
      consumed = null;
    }
  }
  if (!code || !consumed?.meta?.changes) return redirect(failTo);
  let returnTo = "/";
  try {
    const row = await env.DB.prepare("SELECT return_to FROM oauth_states WHERE state = ?").bind(state).first();
    returnTo = safeReturnTo(row?.return_to);
  } catch {
    returnTo = "/";
  }
  try {
    const tokenAnswer = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${url.origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    const tokens = await tokenAnswer.json();
    const claims = tokens?.id_token ? JSON.parse(atob(tokens.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) : null;
    if (!claims?.sub) return redirect(failTo);
    const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
    const id = crypto.randomUUID();
    const expires = new Date(Date.now() + 30 * 86400 * 1000).toISOString();
    await env.DB.prepare(
      "INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(id, await sha256Hex("session:" + token), claims.sub, claims.email ?? null, now(), expires).run();
    return new Response(null, {
      status: 302,
      headers: {
        Location: returnTo,
        "Set-Cookie": `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${30 * 86400}`,
      },
    });
  } catch {
    return redirect(failTo);
  }
}

async function authLogout(env, request) {
  const token = cookieValue(request, COOKIE);
  if (token) {
    await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(await sha256Hex("session:" + token)).run();
  }
  return json({ signed_in: false }, 200, { "Set-Cookie": `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });
}

async function authMe(env, request) {
  const session = await sessionOf(env, request);
  if (!session) return json({ signed_in: false });
  return json({ signed_in: true, email: session.user_email, sub: session.user_sub });
}

// ---- Quota
async function quotaGet(env, request) {
  const hash = await ipHash(request);
  if (!(await rateLimit(env, "quota:" + hash, 60, 60))) return json({ error: "rate_limited" }, 429);
  const session = await sessionOf(env, request);
  const { remaining } = await quotaFor(env, hash);
  let plan = null;
  let accountRemaining = null;
  if (session) {
    const ent = await env.DB.prepare("SELECT plan, pages_remaining FROM entitlements WHERE user_id = ?").bind(session.user_sub).first();
    plan = ent?.plan ?? null;
    accountRemaining = ent?.pages_remaining ?? null;
  }
  return json({
    anonymous_remaining_pages: remaining,
    daily_limit: DAY_LIMIT,
    signed_in: Boolean(session),
    account_remaining_pages: accountRemaining,
    plan,
  });
}

async function quotaConsume(env, request) {
  const hash = await ipHash(request);
  if (!(await rateLimit(env, "consume:" + hash, 3600, 30))) return json({ error: "rate_limited" }, 429);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const fileHash = typeof body?.file_hash === "string" ? body.file_hash.slice(0, 128) : "";
  const pages = Number(body?.pages);
  if (!fileHash || !Number.isInteger(pages) || pages < 1 || pages > 4000) return json({ error: "bad_request" }, 400);
  const day = dayUtc();
  const session = await sessionOf(env, request);
  const ent = session
    ? await env.DB.prepare("SELECT plan, pages_remaining FROM entitlements WHERE user_id = ?").bind(session.user_sub).first()
    : null;

  // A paid plan's pages are keyed by the account, not by the daily anonymous cap
  // (contract: anonymous by IP/device hash, signed-in by account). The same file
  // hash repeated the same day never decrements twice.
  if (ent && ent.plan) {
    const remaining = Math.max(0, Number(ent.pages_remaining) || 0);
    // The same file consumed again the same day is idempotent: no second decrement.
    const repeatEnt = await env.DB.prepare(
      "SELECT pages_used FROM quota_usage WHERE subject_hash = ? AND day = ? AND last_file_hash = ?"
    ).bind("u:" + session.user_sub, day, fileHash).first();
    if (repeatEnt) {
      return json({ remaining_pages: remaining, accepted: true, covered_pages: pages, remaining, daily_limit: DAY_LIMIT, plan: ent.plan });
    }
    const covered = Math.min(pages, remaining);
    if (covered > 0) {
      await env.DB.prepare("UPDATE entitlements SET pages_remaining = pages_remaining - ? WHERE user_id = ?").bind(covered, session.user_sub).run();
    }
    await env.DB.prepare(
      "INSERT INTO quota_usage (subject_hash, day, pages_used, last_file_hash) VALUES (?, ?, 0, ?) ON CONFLICT(subject_hash, day) DO UPDATE SET last_file_hash = excluded.last_file_hash"
    ).bind("u:" + session.user_sub, day, fileHash).run();
    return json({
      remaining_pages: remaining - covered,
      accepted: covered === pages,
      covered_pages: covered,
      remaining: remaining - covered,
      daily_limit: DAY_LIMIT,
      plan: ent.plan,
    });
  }

  const existing = await env.DB.prepare("SELECT pages_used, last_file_hash FROM quota_usage WHERE subject_hash = ? AND day = ?").bind(hash, day).first();
  // Pages this export may include: whatever allowance was still open when the file
  // arrived. Full page counts are stored, so an idempotent repeat recomputes the
  // same covered count exactly (used_before = stored - pages).
  const repeat = Boolean(existing && existing.last_file_hash === fileHash);
  const usedBefore = existing
    ? Math.max(0, repeat ? existing.pages_used - pages : existing.pages_used)
    : 0;
  const covered = Math.min(pages, Math.max(0, DAY_LIMIT - usedBefore));
  const respond = (remaining, accepted) =>
    json({ remaining_pages: remaining, accepted, covered_pages: covered, remaining, daily_limit: DAY_LIMIT, plan: null });
  if (repeat) {
    // Idempotency: the same file consumed again the same day keeps the same remaining count.
    return respond(Math.max(0, DAY_LIMIT - existing.pages_used), existing.pages_used <= DAY_LIMIT);
  }
  const used = (existing?.pages_used ?? 0) + pages;
  await env.DB.prepare(
    "INSERT INTO quota_usage (subject_hash, day, pages_used, last_file_hash) VALUES (?, ?, ?, ?) ON CONFLICT(subject_hash, day) DO UPDATE SET pages_used = excluded.pages_used, last_file_hash = excluded.last_file_hash"
  ).bind(hash, day, used, fileHash).run();
  return respond(Math.max(0, DAY_LIMIT - used), used <= DAY_LIMIT);
}

// ---- Payments (provider not connected: honest refusals, no second path)
async function payStatus(env) {
  const live = Boolean(env.PAYMENT_SECRET_KEY || env.STRIPE_SECRET_KEY || env.STRIPE_SECRET_KEY_LIVE);
  const test = Boolean(env.PAYMENT_TEST_SECRET_KEY || env.STRIPE_SECRET_KEY_TEST);
  return json({
    keysBound: live || test,
    mode: live ? "live" : test ? "test" : "setup",
    project: env.SHIPSITE_PROJECT_ID ?? null,
    products: [],
  });
}

async function payPlan(env) {
  return json({
    paid: false,
    plan: null,
    limits: { daily_free_pages: DAY_LIMIT, monthly_free_pages: 60, files_per_batch: 1, formats: ["xlsx", "csv"], qbo_export: false },
    plans: PLANS,
  });
}

async function payCheckout(env, request) {
  const session = await sessionOf(env, request);
  if (!session) return json({ error: "sign_in_required" }, 401);
  if (!(await rateLimit(env, "checkout:" + session.id, 60, 10))) return json({ error: "rate_limited" }, 429);
  return json({ error: "payment_provider_not_connected" }, 503);
}

async function payWebhook(env, request) {
  // Fail closed: without the provider's signing secret nothing is verifiable,
  // so no event ever writes entitlements from an unverified payload.
  if (!env.PAYMENT_WEBHOOK_SECRET) return json({ error: "invalid_signature" }, 400);
  return json({ error: "invalid_signature" }, 400);
}

async function payEntitlements(env, request) {
  const session = await sessionOf(env, request);
  if (!session) return json({ error: "sign_in_required" }, 401);
  const ent = await env.DB.prepare("SELECT plan, pages_remaining, pack_pages, renews_at FROM entitlements WHERE user_id = ?").bind(session.user_sub).first();
  return json({ plan: ent?.plan ?? null, pages_remaining: ent?.pages_remaining ?? null, renews_at: ent?.renews_at ?? null, pack_pages: ent?.pack_pages ?? null });
}

// ---- Contact (the platform's table; Studio reads it) and events
async function contactPost(env, request) {
  const hash = await ipHash(request);
  if (!(await rateLimit(env, "contact:" + hash, 3600, 5))) return json({ error: "rate_limited", detail: "Too many messages from this address; try again later." }, 429);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const email = typeof body?.email === "string" ? body.email.trim().slice(0, 200) : "";
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 200) : "";
  const message = typeof body?.message === "string" ? body.message.trim().slice(0, 20000) : "";
  const page = typeof body?.page === "string" ? body.page.slice(0, 200) : "/contact/";
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (!valid || !message) return json({ error: "bad_request", detail: "An email address and a message are required." }, 400);
  // The inbox table is the platform's (owner Studio reads production's rows):
  // id "msg_" + 16 hex, path, payload JSON with name, email and message, ISO time.
  const id = "msg_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  await env.DB.prepare(
    "INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)"
  ).bind(id, page, JSON.stringify({ name, email, message }), now()).run();
  return json({ stored: true, id });
}

async function eventsPost(env, request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const name = typeof body?.name === "string" ? body.name.slice(0, 60) : "";
  if (!name) return json({ error: "bad_request" }, 400);
  if (/^(purchase|checkout_)/i.test(name)) return json({ error: "reserved_event" }, 400);
  const id = "evt_" + crypto.getRandomValues(new Uint8Array(8)).reduce((s, b) => s + b.toString(16).padStart(2, "0"), "");
  await env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, sid, occurred_at) VALUES (?, ?, ?, ?, ?, ?)").bind(
    id, name, typeof body?.path === "string" ? body.path.slice(0, 300) : null,
    body?.props ? JSON.stringify(body.props).slice(0, 4000) : null,
    typeof body?.sid === "string" && body.sid ? body.sid.slice(0, 64) : null, now()
  ).run();
  return json({ ok: true });
}

// ---- Router
export async function handleApi(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method;

  if (path === "/api/quota" && method === "GET") return quotaGet(env, request);
  if (path === "/api/quota/consume" && method === "POST") return quotaConsume(env, request);

  if (path === "/api/auth/config" && method === "GET") return authConfig(env);
  if (path === "/api/auth/me" && method === "GET") return authMe(env, request);
  if (path === "/api/auth/google/start" && method === "GET") return authStart(env, request, url);
  if (path === "/api/auth/google/callback" && method === "GET") return authCallback(env, request, url);
  if (path === "/api/auth/logout" && method === "POST") return authLogout(env, request);

  if (path === "/api/pay/status" && method === "GET") return payStatus(env);
  if (path === "/api/pay/plan" && method === "GET") return payPlan(env);
  if (path === "/api/pay/checkout") {
    if (method === "GET" && wantsHtml(request)) return redirect("/pricing/");
    if (method === "POST") return payCheckout(env, request);
    return json({ error: "payment_provider_not_connected" }, 503);
  }
  if (path === "/api/pay/webhook" && method === "POST") return payWebhook(env, request);
  if (path === "/api/pay/entitlements" && method === "GET") return payEntitlements(env, request);
  if (path === "/api/pay/return" && method === "GET") return wantsHtml(request) ? redirect("/pricing/") : json({ error: "payment_provider_not_connected" }, 503);
  if (path === "/api/pay/portal" && method === "GET") {
    if (wantsHtml(request)) return redirect("/");
    const session = await sessionOf(env, request);
    return json({ error: session ? "payment_provider_not_connected" : "sign_in_required" }, session ? 503 : 401);
  }

  if (path === "/api/_site/contact" && method === "POST") return contactPost(env, request);
  if (path === "/api/_site/events" && method === "POST") return eventsPost(env, request);

  return null; // not an API route this site serves — let the asset layer answer
}
