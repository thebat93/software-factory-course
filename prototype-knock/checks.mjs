// PROTOTYPE — runs the four checks through the running app (localhost:5173).
// Run: node --env-file=.env prototype-knock/checks.mjs
const APP = "http://localhost:5173", API = "https://api.knock.app/v1";
const PK = process.env.KNOCK_PUBLIC_API_KEY, FEED = process.env.KNOCK_FEED_CHANNEL_ID;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function as(userId) {
  const r = await fetch(`${APP}/api/switch-user`, { method: "POST", body: new URLSearchParams({ userId }), redirect: "manual" });
  const cookie = r.headers.get("set-cookie").split(";")[0];
  const text = await (await fetch(`${APP}/prototype/knock.data`, { headers: { cookie } })).text();
  const token = text.match(/"(eyJ[^"]+)"/)[1];
  const act = async (intent) => (await fetch(`${APP}/prototype/knock.data?index`, { method: "POST", headers: { cookie }, body: new URLSearchParams({ intent }) })).text();
  return { userId: String(userId), token, act, text };
}
const knock = (path, token, init = {}) => fetch(`${API}${path}`, { ...init, headers: { Authorization: `Bearer ${PK}`, "Content-Type": "application/json", Origin: "http://localhost:5173", ...(token ? { "X-Knock-User-Token": token } : {}) } });
const feed = async (u, uid = u.userId, tok = u.token) => { const r = await knock(`/users/${uid}/feeds/${FEED}`, tok); return { status: r.status, cors: r.headers.get("access-control-allow-origin"), body: await r.json().catch(() => null) }; };
const summary = (f) => f.body?.meta ? `${f.body.meta.total_count} items, unread ${f.body.meta.unread_count}, unseen ${f.body.meta.unseen_count}` : JSON.stringify(f.body).slice(0, 120);

console.log("\n=== 1. Signed user tokens ===");
const james = await as(6), olivia = await as(7), marcus = await as(3);
let f = await feed(james); console.log("James own feed + token:", f.status, "CORS:", f.cors);
f = await feed(james, "6", null); console.log("James feed, no token:", f.status, summary(f));
f = await feed(james, "7"); console.log("Olivia's feed with James's token:", f.status, summary(f));
f = await feed(olivia); console.log("Olivia own feed + token:", f.status);

console.log("\n=== 2. Triggering (Discussion Reply -> James) ===");
const before = await feed(james);
console.log("trigger:", (await james.act("trigger-discussion-reply")).slice(0, 200));
await sleep(4000);
f = await feed(james); console.log("James feed:", summary(before), "->", summary(f));
const item = f.body.entries[0];
console.log("newest item:", item?.source.key, "|", item?.actors.map(a => a.name), "|", item?.blocks?.[0]?.rendered?.trim(), "|", item?.data?.url);
console.log("Olivia feed (should not have it):", summary(await feed(olivia)), (await feed(olivia)).body.entries.some(e => e.id === item?.id));

console.log("\n=== 3. Headless feed API ===");
const ids = f.body.entries.map(e => e.id);
let r = await knock(`/messages/batch/seen`, james.token, { method: "POST", body: JSON.stringify({ message_ids: ids }) }); console.log("batch/seen:", r.status, summary(await feed(james)));
r = await knock(`/messages/batch/read`, james.token, { method: "POST", body: JSON.stringify({ message_ids: [ids[0]] }) }); console.log("batch/read (1):", r.status, summary(await feed(james)));
r = await knock(`/messages/batch/unread`, james.token, { method: "POST", body: JSON.stringify({ message_ids: [ids[0]] }) }); console.log("batch/unread (1):", r.status, summary(await feed(james)));
r = await knock(`/messages/batch/read`, olivia.token, { method: "POST", body: JSON.stringify({ message_ids: [ids[0]] }) }); console.log("Olivia marks James's message read:", r.status, (await r.text()).slice(0, 150), "->", summary(await feed(james)));
f = await feed(james); console.log("pagination fields:", JSON.stringify(f.body.page_info));

console.log("\n=== 4. Preferences (new Enrollment -> Marcus) ===");
const count = async () => (await feed(marcus)).body.entries.filter(e => e.source.key === "new-enrollment").length;
const step = async (label, intent) => { if (intent) console.log(label, "->", (await marcus.act(intent)).slice(0, 160)); const n0 = await count(); await marcus.act("trigger-new-enrollment"); await sleep(4000); console.log(`  trigger after "${label}": new-enrollment items ${n0} -> ${await count()}`); };
await step("clear prefs (nothing written)", "clear-prefs");
await step("opt-out (Cadence default write)", "opt-out");
await step("opt-in", "opt-in");
await step("opt-out again", "opt-out");
