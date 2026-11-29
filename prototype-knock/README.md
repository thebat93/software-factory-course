# PROTOTYPE — Knock spike (throwaway, never merge)

Answers [Does Knock hold up against Cadence?](https://github.com/thebat93/software-factory-course/issues/25). Verdict and results are in the resolution comment on that issue.

- `app/routes/prototype.knock.tsx`: page at `/prototype/knock`. Switch users in DevUI.
- `app/lib/knock.prototype.server.ts`: identify, sign token, trigger, preferences.
- `checks.mjs`: runs checks 1–4 through the running app. `check4.mjs`: check 4 with the environment default. `xuser*.mjs`: cross-user batch-endpoint probes.

Run: `npm run dev`, then `node --env-file=.env prototype-knock/checks.mjs`.
Needs the Knock Development env set up as the issue describes (workflows `discussion-reply` and `new-enrollment`, categories `discussions` and `enrollments`, enhanced security on, environment default `enrollments` off).
