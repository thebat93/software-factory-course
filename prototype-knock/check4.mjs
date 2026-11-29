// PROTOTYPE — check 4 with the environment default in place.
import Knock from "@knocklabs/node";
const APP = "http://localhost:5173", API = "https://api.knock.app/v1";
const PK = process.env.KNOCK_PUBLIC_API_KEY, FEED = process.env.KNOCK_FEED_CHANNEL_ID;
const knock = new Knock({ apiKey: process.env.KNOCK_API_KEY });
const r0 = await fetch(`${APP}/api/switch-user`, { method: "POST", body: new URLSearchParams({ userId: 3 }), redirect: "manual" });
const cookie = r0.headers.get("set-cookie").split(";")[0];
const token = (await (await fetch(`${APP}/prototype/knock.data`, { headers: { cookie } })).text()).match(/"(eyJ[^"]+)"/)[1];
const act = (intent) => fetch(`${APP}/prototype/knock.data?index`, { method: "POST", headers: { cookie }, body: new URLSearchParams({ intent }) });
const count = async () => (await (await fetch(`${API}/users/3/feeds/${FEED}`, { headers: { Authorization: `Bearer ${PK}`, "X-Knock-User-Token": token } })).json()).entries.filter(e => e.source.key === "new-enrollment").length;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
// A brand-new Knock user who never had preferences written.
const fresh = `prototype-fresh-${Date.now()}`;
await knock.users.update(fresh, { name: "Fresh Instructor" });
const run = await knock.workflows.trigger("new-enrollment", { recipients: [fresh], data: { course_title: "X", url: "/" } });
await sleep(5000);
let msgs = []; for await (const m of knock.users.listMessages(fresh)) msgs.push(m);
console.log(`brand-new user (no prefs ever written): ${msgs.length} messages`);
for (const [label, intent] of [["Marcus: clear own prefs (env default only)", "clear-prefs"], ["Marcus: opt in", "opt-in"], ["Marcus: opt out", "opt-out"], ["Marcus: opt in again", "opt-in"]]) {
  await act(intent);
  const prefs = await knock.users.getPreferences("3", "default");
  const n0 = await count(); await act("trigger-new-enrollment"); await sleep(5000);
  console.log(`${label}: user prefs.categories=${JSON.stringify(prefs.categories)} -> new-enrollment items ${n0} -> ${await count()}`);
}
await act("clear-prefs");
