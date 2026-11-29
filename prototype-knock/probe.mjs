// PROTOTYPE probe — throwaway. Run: node --env-file=.env prototype-knock/probe.mjs
import Knock, { signUserToken } from "@knocklabs/node";
const knock = new Knock({ apiKey: process.env.KNOCK_API_KEY });
const feed = process.env.KNOCK_FEED_CHANNEL_ID;
const pub = process.env.KNOCK_PUBLIC_API_KEY;
const uid = "probe-user";
await knock.users.update(uid, { name: "Probe" });
for (const key of ["discussion-reply", "new-enrollment"]) {
  try { const r = await knock.workflows.trigger(key, { recipients: [uid], data: {} }); console.log("trigger", key, r); }
  catch (e) { console.log("trigger", key, e.status, e.message); }
}
const token = await signUserToken(uid);
for (const [label, headers] of [["no token", {}], ["token", { "X-Knock-User-Token": token }], ["bad token", { "X-Knock-User-Token": token.slice(0, -4) + "AAAA" }]]) {
  const r = await fetch(`https://api.knock.app/v1/users/${uid}/feeds/${feed}`, { headers: { Authorization: `Bearer ${pub}`, ...headers } });
  console.log("feed", label, r.status, (await r.text()).slice(0, 300));
}
const def = await knock.users.getPreferences(uid, "default").catch(e => `${e.status} ${e.message}`);
console.log("prefs", JSON.stringify(def));
