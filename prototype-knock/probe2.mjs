import Knock from "@knocklabs/node";
const knock = new Knock({ apiKey: process.env.KNOCK_API_KEY });
for (const key of ["discussion-reply", "new-enrollment", "discussion_reply", "new_enrollment", "discussionreply"]) {
  try { console.log(key, await knock.workflows.trigger(key, { recipients: ["probe-user"], data: {} })); }
  catch (e) { console.log(key, e.status, e.message.slice(0, 80)); }
}
