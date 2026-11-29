const APP = "http://localhost:5173", API = "https://api.knock.app/v1";
const PK = process.env.KNOCK_PUBLIC_API_KEY, FEED = process.env.KNOCK_FEED_CHANNEL_ID;
async function tok(userId) {
  const r = await fetch(`${APP}/api/switch-user`, { method: "POST", body: new URLSearchParams({ userId }), redirect: "manual" });
  const cookie = r.headers.get("set-cookie").split(";")[0];
  return (await (await fetch(`${APP}/prototype/knock.data`, { headers: { cookie } })).text()).match(/"(eyJ[^"]+)"/)[1];
}
const sub = (t) => JSON.parse(Buffer.from(t.split(".")[1], "base64url")).sub;
const j = await tok(6), o = await tok(7);
console.log("subs:", sub(j), sub(o));
const call = (p, t, body) => fetch(`${API}${p}`, { method: "POST", headers: { Authorization: `Bearer ${PK}`, "Content-Type": "application/json", "X-Knock-User-Token": t }, body: JSON.stringify(body) });
const feed = await (await fetch(`${API}/users/6/feeds/${FEED}`, { headers: { Authorization: `Bearer ${PK}`, "X-Knock-User-Token": j } })).json();
const ids = feed.entries.map(e => e.id);
console.log("James ids:", ids);
await call(`/messages/batch/unread`, j, { message_ids: ids });
const r = await call(`/messages/batch/read`, o, { message_ids: [ids[0]] });
const b = await r.json(); console.log("Olivia read:", r.status, b.length, b.map(m => ({ id: m.id, recipient: m.recipient, read_at: m.read_at })));
