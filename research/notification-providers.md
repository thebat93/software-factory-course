# Which notification providers fit Cadence?

Ticket: [#2](https://github.com/thebat93/software-factory-course/issues/2). Map: [#1](https://github.com/thebat93/software-factory-course/issues/1).

Date of research and pricing data: **2026-11-28**. Pricing pages change often. Do a check of the pricing page again before you make a commitment.

## Scope and constraints

- Cadence uses React Router v7 (framework mode, SSR) and SQLite/Drizzle.
- We want an in-app notification feed only. No email, push, or SMS.
- The provider must be hosted SaaS. No self-hosting.
- The free tier must be sufficient for a dev project.
- A prebuilt React inbox component is preferred, but not required.

## Summary table

| Provider | Free tier (in-app relevant) | Prebuilt React inbox | Real-time | Browser auth | Read / seen / archive | Preferences on free tier | Dev environment |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Knock** | 10,000 messages/month, no hard cap, unlimited environments, unlimited feed retention, Knock branding | Yes: `NotificationFeedPopover`, `NotificationFeed`, `NotificationIconButton` | WebSocket | Public key + `userToken` (RS256 JWT, "enhanced security mode") | Seen, read, archived, interacted | Yes (API; hosted page or custom UI) | Yes: development + production, isolated |
| **Novu Cloud** | 10,000 workflow runs/month, max 5 workflows, 3 team members, 24 h activity-log retention, Novu branding | Yes: `<Inbox />` with Bell, Notifications, Preferences parts | WebSocket | Application identifier + `subscriberHash` (HMAC-SHA256) | Seen, read, archived, snoozed | Yes, built into `<Inbox />` | Yes: Dev + Prod |
| **Courier** | 10,000 sends/month (one send = one template to one recipient) | Yes: `<CourierInbox />`, `<CourierInboxPopupMenu />`, `<CourierToast />`, `<CourierPreferences />` | Real-time sync (transport not named) | JWT from `POST /auth/issue-token`, scoped | Read, unread, opened, archived | Yes, `<CourierPreferences />` | Yes: Test environment (counts toward quota) |
| **MagicBell** | 1,000 deliveries/month, 1 project | Yes: `Inbox`, `FloatingInbox`, `UserPreferences` | Persistent connection (transport not named) | User JWT (HS256, project secret) | Read, seen, archived | Yes, `UserPreferences` | Not documented on free tier (1 project) |
| **SuprSend** | 10,000 notifications/month, no hard stop, SuprSend branding | Yes: `<Inbox />` popover, full-screen, side-sheet | Socket | Public key + `userToken` (ES256 JWT, "enhanced security mode") | Seen, read, archived, interacted | **No** (Preferences not on Free) | Yes: Sandbox, Staging, Production workspaces |
| **Stream Feeds (v3)** | 5,000 activities + 125,000 API calls/month, hard caps (overage "Not allowed") | **No** inbox component; hooks only | WebSocket | User token signed by server secret | Seen, read (`track_seen`, `track_read`); no archive | No notification-preference feature (activity-feed product) | Not documented on pricing page |

## Per-provider notes

### Knock

- **Free tier.** The free plan is $0 with 10,000 messages per month. "We don't hard cap your messages." It includes in-app feeds with prebuilt components, unlimited feed retention, and unlimited isolated environments. You cannot remove Knock branding. Source: <https://knock.app/pricing>.
- **React inbox.** The package is `@knocklabs/react`. Components: `NotificationFeedPopover`, `NotificationFeed`, `NotificationIconButton`. A full set of headless hooks is also available. Source: <https://docs.knock.app/in-app-ui/react/overview>.
- **Look and feel.** You can override CSS variables with the `--rnf-` prefix, or replace all CSS. All classes start with `rnf-`. `colorMode` gives dark mode. `renderItem` replaces a notification cell, and `renderHeader` replaces the header. Source: <https://docs.knock.app/in-app-ui/react/feed>.
- **Real-time.** The feed updates over a socket. You can need a CSP change to permit Knock WebSocket hosts. Source: <https://docs.knock.app/in-app-ui/react/feed>.
- **Auth.** The browser sends the public API key and a `userToken`. The server signs an RS256 JWT with a signing key (`sub` = user ID). `@knocklabs/node` has `signUserToken`. Enhanced security mode is off by default. The docs say "Production environments should enable enhanced security mode". Without it, "a request with your public key can act as any user". Source: <https://docs.knock.app/in-app-ui/security-and-authentication>.
- **States.** The popover marks items as seen when it opens. `markAsRead` sets read. The feed has status filters (for example `FilterStatus.Unread`). Source: <https://docs.knock.app/in-app-ui/react/feed>.
- **Preferences.** Preference sets per workflow, category, channel type, and channel. There is a hosted preference page or a custom UI on the preferences API. Source: <https://docs.knock.app/preferences/overview>.
- **Dev environment.** Development and production are isolated: separate API keys and separate data. You promote content from development to production. Source: <https://docs.knock.app/concepts/environments>.
- **SSR.** The docs do not mention SSR. Render the feed on the client only (see "SSR with React Router v7" below).

### Novu Cloud

- **Free tier.** $0, 10,000 workflow runs per month, up to 5 workflows, up to 3 team members, 2 environments (Dev + Prod), 24 h activity-feed retention, unlimited subscribers. The page shows no overage option for Free. Source: <https://novu.co/pricing>.
- **React inbox.** `@novu/react` with `<Inbox />`. It needs React 18 or later. Sub-components: Bell, Notifications, InboxContent, Preferences. Hooks are also available. Source: <https://docs.novu.co/platform/inbox/overview>.
- **Look and feel.** The `appearance` prop has `baseTheme` (a `dark` theme), `variables` (colors, font size, border radius), `elements` (style object or class string per element, so Tailwind classes work), `icons`, and `animations`. Many `elements` keys accept a function that gets runtime context. Source: <https://docs.novu.co/platform/inbox/configuration/styling>.
- **Real-time.** WebSocket. `realtime: false` turns off the subscription. Source: <https://docs.novu.co/platform/sdks/react/hooks/use-notifications>.
- **Auth.** The browser sends `applicationIdentifier` and the subscriber ID. For production, turn on HMAC: the server calculates `HMAC-SHA256(secretKey, subscriberId)` with Node `crypto` and gives it to `<Inbox subscriberHash>`. When HMAC is on, the Inbox "will not load" without the hash. You cannot remove branding on the free plan. Source: <https://docs.novu.co/platform/inbox/prepare-for-production>.
- **States.** `isRead`, `isSeen`, `isArchived`, `isSnoozed`, with methods `read()`, `unread()`, `seen()`, `archive()`, `unarchive()`, `snooze()`, and bulk `readAll`, `seenAll`, `archiveAll`. Source: <https://docs.novu.co/platform/sdks/react/hooks/use-notifications>.
- **Preferences.** Built into the Inbox. Subscribers control workflows and channels. Source: <https://docs.novu.co/platform/inbox/overview>.
- **SSR / routing.** There is a Remix quickstart (classic Remix imports) and a React + React Router quickstart. There is no React Router v7 framework-mode guide. `routerPush` connects notification clicks to `useNavigate`. Sources: <https://docs.novu.co/platform/quickstart/remix>, <https://docs.novu.co/platform/inbox/advanced-customization/notification-click-behavior>.
- **Risk.** The 5-workflow limit and the 24 h activity-log retention make debugging harder on the free tier.

### Courier

- **Free tier.** 10,000 sends per month. One send is one template to one recipient. Sends from the Test environment count the same as Production. More than 10,000 needs a card and the Business plan ($0.005 per send). Source: <https://www.courier.com/pricing>.
- **React inbox.** `@trycourier/courier-react` (v9, React 18+). `<CourierInbox />`, `<CourierInboxPopupMenu />`, `<CourierToast />`, `<CourierPreferences />`, and the `useCourier()` hook. Theme objects: `CourierInboxTheme`, `CourierToastTheme`, `CourierPreferencesTheme`. Source: <https://www.courier.com/docs/platform/inbox/inbox-overview>.
- **Real-time.** The components "sync in real time across a user's devices". A custom UI must call `inbox.listenForUpdates()`. Sources: <https://www.courier.com/docs/platform/inbox/inbox-overview>, <https://www.courier.com/docs/sdk-libraries/courier-react-web>.
- **Auth.** The server calls `POST /auth/issue-token` (Node: `client.auth.issueToken` in `@trycourier/courier`) with scope `user_id:<id> inbox:read:messages inbox:write:events`. The browser calls `signIn({ userId, jwt })`. Always set `expires_in`, because a token without it never expires. The SDK does not refresh tokens. Source: <https://www.courier.com/docs/platform/inbox/authentication>.
- **States.** `inbox:write:events` lets the user mark messages read, opened, or archived. Source: <https://www.courier.com/docs/platform/inbox/authentication>.
- **SSR.** The inbox is a custom element that exists only in the browser. The Next.js guide says that you can import the package on the server safely, and you do not need `ssr: false`. Source: <https://www.courier.com/docs/guides/add-an-inbox-to-nextjs>.

### MagicBell

- **Free tier.** "Builder" plan, $0, 1,000 deliveries per month, unlimited users, 1 project. The Builder overage rate is not stated. Source: <https://www.magicbell.com/pricing>.
- **React inbox.** `@magicbell/react` with `ContextProvider`, `Inbox`, `FloatingInbox`, `InlineNotification`, `ToastContainer`, `UserPreferences`. Theming by CSS variables (`--magicbell-*`) and class names. `ItemComponent` replaces a row. Source: <https://www.magicbell.com/docs/libraries/magicbell-react>.
- **Real-time.** "Maintains a persistent connection". The transport is not named. Source: <https://www.magicbell.com/docs/channels/in_app>.
- **Auth.** User JWT, HS256, signed with the project secret key. Claims: `user_external_id` or `user_email`, and `api_key`. Source: <https://www.magicbell.com/docs/api/authentication/user>.
- **States.** Read, seen, archived (`read_at`, `seen_at`, archive action). Source: <https://www.magicbell.com/docs/primitive/notification>.
- **Node SDK.** "Browser/Node Client" at <https://www.magicbell.com/docs/libraries/magicbell-js>.
- **Risk.** 1,000 deliveries is 10 times less than the others. No documented dev environment on the free plan.

### SuprSend

- **Free tier.** $0, 10,000 notifications per month. "We do not stop processing and sending your notification requests" on overage. In-app feed with SuprSend branding. **Preferences, batching/digest, and multi-tenant are not on Free.** Source: <https://www.suprsend.com/pricing>.
- **React inbox.** `@suprsend/react` (`@suprsend/react-inbox` is end of support). Drop-in popover, full-screen, and side-sheet feeds, or headless hooks. Source: <https://docs.suprsend.com/docs/inbox-react>.
- **Look and feel.** `theme` object, `themeType` (dark/light), and replaceable bell, badge, loader, empty state, notification card, and header parts. Toasts are not included by default. Source: <https://docs.suprsend.com/docs/react-in-app-feed>.
- **Real-time.** Socket, with a connection-status indicator. Source: <https://docs.suprsend.com/docs/react-in-app-feed>.
- **Auth.** ES256 JWT signed with a signing key. Claims: `entity_type: 'subscriber'`, `entity_id`, `exp`, `iat`, `scope`. `refreshUserToken` callback. Required only in enhanced security mode. Source: <https://docs.suprsend.com/docs/client-authentication>.
- **States.** Notification JSON has `seen_on`, `read_on`, `archived`, `interacted_on`. Source: <https://docs.suprsend.com/docs/react-sdk-headless-feed>.
- **Dev environment.** Sandbox, Staging, and Production workspaces, isolated. Source: <https://docs.suprsend.com/docs/go-live-checklist>.

### Stream Feeds (v3)

- **Free tier.** "Build" plan: 125,000 API calls and 5,000 activities per month. Overage is "Not allowed", so these are hard caps. A separate Maker account gives $100 monthly credit for teams of fewer than 5 people with less than $10k monthly revenue. Source: <https://getstream.io/activity-feeds/pricing/>.
- **React.** `@stream-io/feeds-react-sdk`. Hooks and a state layer only. No prebuilt inbox component. Source: <https://getstream.io/activity-feeds/docs/react/>.
- **Real-time.** WebSocket (`getOrCreate({ watch: true })`). Source: <https://getstream.io/activity-feeds/docs/react/>.
- **Auth.** The backend signs a user token with the API secret. The browser calls `connectUser({ id }, token)`. Source: <https://getstream.io/activity-feeds/docs/react/>.
- **States.** `track_seen` and `track_read` on the notification feed group; `notification_status` gives unread/unseen counts. No archive state. Source: <https://getstream.io/activity-feeds/docs/react/notification-feeds/>.
- **Fit.** Stream is an activity-feed product (likes, comments, follows). It has no workflow engine and no notification preferences. We must build the inbox UI.

## SSR with React Router v7

No provider documents React Router v7 framework mode. All six inbox libraries need the browser (WebSocket, `window`, custom elements). For Cadence:

1. Render the inbox only on the client. For example, mount it after hydration (a `useEffect` flag or a `ClientOnly` wrapper), or load it with `React.lazy` in a client-only boundary.
2. Make the user token or HMAC hash in a server `loader` from the session user. Give it to the component as loader data. Never take the user ID from the request body.
3. Keep the secret key (Knock signing key, Novu secret key, Courier API key) in server environment variables only.

Courier states that its package is safe to import on the server. The other vendors do not say this, so use a client-only boundary for them.

## Recommendation: shortlist of two

1. **Knock.** It has the most complete fit for the in-app-only case. The free tier (10,000 messages per month, no hard cap) is sufficient. It has unlimited isolated environments, unlimited feed retention, a mature React feed with deep customization (CSS variables, `renderItem`, headless hooks), all four states, and a full preferences model. Signed RS256 user tokens with a Node helper are the safe default.
2. **Novu Cloud.** It has the most complete prebuilt Inbox: built-in preferences UI, archive, snooze, and very flexible styling (`appearance.elements` accepts Tailwind classes, which match Cadence's stack). Browser auth is a simple HMAC that we can make with Node `crypto`. Dev + Prod environments are included. Risks: a limit of 5 workflows and 24 h activity-log retention on Free.

Close third: **Courier** (10,000 sends, scoped JWT, documented SSR-safe import, archive state). It lost to Novu on Inbox styling detail and to Knock on environment isolation (Test sends count toward the quota).

Not recommended:

- **MagicBell**: only 1,000 deliveries per month and no documented dev environment on Free.
- **SuprSend**: preferences are not on the free plan.
- **Stream Feeds**: no prebuilt inbox, hard caps, and no preferences or workflow features.

## Open questions

- Knock: the free plan does not include per-tenant preferences. Cadence probably does not need them.
- Novu: check if the 5-workflow limit is sufficient for the planned notification types.
- Verify each recommended SDK in a small client-only prototype in React Router v7 before a final choice.
