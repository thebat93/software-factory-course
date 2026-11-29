// PROTOTYPE — repeat the cross-user batch/read call; record any echo of James's message.
import Knock from "@knocklabs/node";
const APP = "http://localhost:5173", API = "https://api.knock.app/v1";
const PK = process.env.KNOCK_PUBLIC_API_KEY, FEED = process.env.KNOCK_FEED_CHANNEL_ID;
const knock = new Knock({ apiKey: process.env.KNOCK_API_KEY });
async function tok(userId) {
  const r = await fetch(`${APP}/api/switch-user`, { method: "POST", body: new URLSearchParams({ userId }), redirect: "manual" });
  const cookie = r.headers.get("set-cookie").split(";")[0];
  return (await (await fetch(`${APP}/prototype/knock.data`, { headers: { cookie } })).text()).match(/"(eyJ[^"]+)"/)[1];
}
const j = await tok(6), o = await tok(7);
const call = (p, t, body) => fetch(`${API}${p}`, { method: "POST", headers: { Authorization: `Bearer ${PK}`, "Content-Type": "application/json", "X-Knock-User-Token": t }, body: JSON.stringify(body) });
const feed = await (await fetch(`${API}/users/6/feeds/${FEED}`, { headers: { Authorization: `Bearer ${PK}`, "X-Knock-User-Token": j } })).json();
const ids = feed.entries.map(e => e.id);
let echoes = 0, changed = 0, sample;
for (let i = 0; i < 10; i++) {
  for (const op of ["read", "seen", "archived"]) {
    const b = await (await call(`/messages/batch/${op}`, o, { message_ids: ids })).json();
    if (b.length) { echoes++; sample ??= { op, msg: b[0] }; }
  }
}
await new Promise(r => setTimeout(r, 3000));
for (const id of ids) { const m = await knock.messages.get(id); if (m.read_at || m.seen_at || m.archived_at) changed++; }
console.log(`30 cross-user calls: ${echoes} echoed James's messages; ${changed}/${ids.length} messages changed on the server`);
if (sample) console.log("sample echo:", sample.op, JSON.stringify(sample.msg).slice(0, 700));
