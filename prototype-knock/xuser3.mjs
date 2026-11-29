import Knock from "@knocklabs/node";
const APP = "http://localhost:5173", API = "https://api.knock.app/v1";
const PK = process.env.KNOCK_PUBLIC_API_KEY, FEED = process.env.KNOCK_FEED_CHANNEL_ID;
const knock = new Knock({ apiKey: process.env.KNOCK_API_KEY });
async function sess(userId) {
  const r = await fetch(`${APP}/api/switch-user`, { method: "POST", body: new URLSearchParams({ userId }), redirect: "manual" });
  const cookie = r.headers.get("set-cookie").split(";")[0];
  const token = (await (await fetch(`${APP}/prototype/knock.data`, { headers: { cookie } })).text()).match(/"(eyJ[^"]+)"/)[1];
  return { cookie, token };
}
const j = await sess(6), o = await sess(7);
const call = (p, t, body) => fetch(`${API}${p}`, { method: "POST", headers: { Authorization: `Bearer ${PK}`, "Content-Type": "application/json", "X-Knock-User-Token": t }, body: JSON.stringify(body) });
await fetch(`${APP}/prototype/knock.data?index`, { method: "POST", headers: { cookie: j.cookie }, body: new URLSearchParams({ intent: "trigger-discussion-reply" }) });
await new Promise(r => setTimeout(r, 4000));
const feed = await (await fetch(`${API}/users/6/feeds/${FEED}`, { headers: { Authorization: `Bearer ${PK}`, "X-Knock-User-Token": j.token } })).json();
const id = feed.entries[0].id;
for (let i = 0; i < 3; i++) {
  const r = await call(`/messages/batch/read`, o.token, { message_ids: [id] });
  const b = await r.json(); const m = await knock.messages.get(id);
  console.log(`try ${i}: Olivia read -> ${r.status}, returned ${b.length} (recipient ${b[0]?.recipient}), server read_at=${m.read_at}`);
  await call(`/messages/batch/unread`, j.token, { message_ids: [id] });
}
// detail: what Olivia gets back, and server state after a delay
await call(`/messages/batch/unread`, j.token, { message_ids: [id] });
const r = await call(`/messages/batch/read`, o.token, { message_ids: [id] });
const b = await r.json();
console.log("returned keys:", b[0] && Object.keys(b[0]), "\nread_at in response:", b[0]?.read_at, "\ndata:", JSON.stringify(b[0]?.data));
await new Promise(r => setTimeout(r, 5000));
const m = await knock.messages.get(id); console.log("server after 5s: read_at=", m.read_at);
const f2 = await (await fetch(`${API}/users/6/feeds/${FEED}`, { headers: { Authorization: `Bearer ${PK}`, "X-Knock-User-Token": j.token } })).json();
console.log("James feed:", f2.meta, f2.entries.find(e => e.id === id)?.read_at);
