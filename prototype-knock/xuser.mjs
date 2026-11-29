// PROTOTYPE — cross-user batch status probe.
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
const call = (p, t, body) => fetch(`${API}${p}`, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${PK}`, "Content-Type": "application/json", "X-Knock-User-Token": t }, body: body && JSON.stringify(body) });
const feedJ = await (await call(`/users/6/feeds/${FEED}`, j)).json();
const id = feedJ.entries[0].id;
const state = async () => { const m = await knock.messages.get(id); return `read_at=${m.read_at} seen_at=${m.seen_at} archived_at=${m.archived_at} recipient=${JSON.stringify(m.recipient)}`; };
await call(`/messages/batch/unread`, j, { message_ids: [id] }); await call(`/messages/batch/unseen`, j, { message_ids: [id] });
console.log("start (server view):", await state());
for (const op of ["read", "seen", "archived"]) {
  const r = await call(`/messages/batch/${op}`, o, { message_ids: [id] });
  const b = await r.json();
  console.log(`Olivia batch/${op}:`, r.status, "returned", b.length, "msgs; first recipient:", JSON.stringify(b[0]?.recipient), "has data:", !!b[0]?.data);
  console.log("   server view:", await state());
}
for (const p of [`/messages/${id}`, `/messages/${id}/content`]) { const r = await call(p, o); console.log(`Olivia GET ${p}:`, r.status, (await r.text()).slice(0, 100)); }
for (const op of ["unarchived", "unread", "unseen"]) await call(`/messages/batch/${op}`, j, { message_ids: [id] });
console.log("restored:", await state());
