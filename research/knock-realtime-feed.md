# Can the Notification Feed update live from Knock?

Ticket: [#26](https://github.com/thebat93/software-factory-course/issues/26). Parent: [#16](https://github.com/thebat93/software-factory-course/issues/16).

Date of research: **2026-11-29**. SDK version read: `@knocklabs/client` **0.23.1** (npm, published 2026-11-06). `main` on GitHub is 0.23.2. The only change there is a `@tanstack/store` bump, so the realtime behaviour is the same.

## Answer

**Yes.** Cadence can get live updates without Knock's React components. Use `@knocklabs/client` headless, and only for the socket. Put it behind the Cadence provider interface. Do not call its mark methods.

- The socket sends only a `new-message` event with the new badge counts. It does not send the item. The client must fetch the feed again to get the item.
- The socket uses the same signed user token as the REST calls, so it works with enhanced security.
- Token refresh works through `onUserTokenExpiring`. The SDK then closes the socket and opens a new one with the new token.
- Cost: about **30–33 KB gzip** in the browser bundle. Knock does not publish a limit on socket connections. Pricing counts messages, not connections.
- Keep a slow fallback refetch: on window focus, and every 60 s while the tab is visible. The socket does not tell you about read or seen changes, and it closes in hidden tabs.
- If you stay on polling only: the feed endpoint permits **5 requests/s per user**. A 10 s poll uses 2% of that. A 5 s poll is also safe.

## 1. Enhanced security, payload, and per-user scope

### How the SDK connects

1. The SDK sends `POST /v1/sockets/connect` with the public key (`Authorization: Bearer pk_…`) and the user token (`X-Knock-User-Token`). The response gives a signed `wss://` URL and `expires_at`. The SDK keeps that URL in a cache and uses it again for reconnects until it expires. Sources: [`gatewayTransport.ts`](https://github.com/knocklabs/javascript/blob/main/packages/client/src/gatewayTransport.ts) (`fetchSocketConnectUrl`), [`api.ts`](https://github.com/knocklabs/javascript/blob/main/packages/client/src/api.ts) (constructor, `cacheUntilExpired`). This step is new in 0.23.0: "The Knock API client now makes a request to the `POST /v1/sockets/connect` endpoint of the Knock API before establishing a WebSocket connection" ([CHANGELOG](https://github.com/knocklabs/javascript/blob/main/packages/client/CHANGELOG.md)).
2. The SDK opens a Phoenix socket on that URL. It adds `user_token`, `api_key` and `branch_slug` as query params ([`api.ts`](https://github.com/knocklabs/javascript/blob/main/packages/client/src/api.ts)).
3. The feed joins the Phoenix channel `feeds:<channel_id>:<user_id>`. The join params are the feed filters (tenant, status, archived, …) keyed by a random client reference id ([`socket-manager.ts`](https://github.com/knocklabs/javascript/blob/main/packages/client/src/clients/feed/socket-manager.ts), [`feed.ts`](https://github.com/knocklabs/javascript/blob/main/packages/client/src/clients/feed/feed.ts) `socketChannelTopic`).

So the socket uses the same credential as the REST feed call. The docs say that with enhanced security on, "Knock will reject requests from the client using your public API key that do not include a signed user token" ([security docs](https://docs.knock.app/in-app-ui/security-and-authentication)).

### What the socket sends

The only event is `new-message`. The docs say: "Will not contain the full message contents, but will include metadata about the updated badge counts. Might be throttled." ([in-app API overview](https://docs.knock.app/in-app-ui/api-overview#real-time-delivery)).

The payload in the source is ([`socket-manager.ts`](https://github.com/knocklabs/javascript/blob/main/packages/client/src/clients/feed/socket-manager.ts)):

```ts
{ event: "new-message",
  metadata: FeedMetadata,                       // deprecated, top level
  data: { [clientRefId]: { metadata: FeedMetadata } },
  attn: [clientRefId, ...] }                    // which feed clients must react
```

`FeedMetadata` is `{ total_count, unread_count, unseen_count }`. The server applies each client's filters, so the counts match the filters of that client.

When the event arrives, the SDK sets the badge counts at once. Then it calls `GET /v1/users/{id}/feeds/{channel}` with `before=<cursor of current first item>` to get the new items ([`feed.ts`](https://github.com/knocklabs/javascript/blob/main/packages/client/src/clients/feed/feed.ts) `onNewMessageReceived`). If the SDK store has no items (because our code does the fetching), `before` is empty, so the SDK fetches page 1. It then emits `items.received.realtime` with `{ items, metadata }`.

There is **no** socket event for read, seen, or archived changes. A mark-read in one tab or device does not reach another tab through the socket.

### Per-user scope

- The channel topic contains the user id. The socket carries the signed token whose `sub` is that user.
- The docs do not say in words that the server refuses a join to another user's topic. We could not test it (see "Open questions"). Treat this as **likely, not proven**.
- The badge counts are the only data on the socket. The items come through the REST feed endpoint, which already checks the token. So even in the worst case, a wrong join leaks counts, not message content.

## 2. Token expiry

- `knock.authenticate(user, token, { onUserTokenExpiring, timeBeforeExpirationInMs })` sets a timer. It decodes `exp` from the JWT and calls the callback `timeBeforeExpirationInMs` (default **30 000 ms**) before expiry. The callback returns the new token (a `Promise<string>`) ([`knock.ts`](https://github.com/knocklabs/javascript/blob/main/packages/client/src/knock.ts) `maybeScheduleUserTokenExpiration`).
- With the new token, the SDK calls `authenticate` again. Changed credentials cause: leave all feed channels, disconnect the socket, make a new API client and a new socket, rejoin the feeds that called `listenForUpdates()` ([`knock.ts`](https://github.com/knocklabs/javascript/blob/main/packages/client/src/knock.ts) `authenticate`, [`clients/feed/index.ts`](https://github.com/knocklabs/javascript/blob/main/packages/client/src/clients/feed/index.ts) `reinitializeInstances`).
- The docs say: "At any time your application can call the `authenticate` method again with an updated user token and the connection to the Knock real-time service will be restarted." ([security docs](https://docs.knock.app/in-app-ui/security-and-authentication#handling-token-expiration)).
- Guards (0.22.x): only one timer per instance. If the new token does not expire later than the old one, the SDK stops and does not re-authenticate, so it cannot loop ([CHANGELOG](https://github.com/knocklabs/javascript/blob/main/packages/client/CHANGELOG.md), `refreshMakesProgress` in `knock.ts`).
- If the token is not refreshed, reconnects fail. The backoff grows to a **10 min** cap ([`api.ts`](https://github.com/knocklabs/javascript/blob/main/packages/client/src/api.ts) `SOCKET_RECONNECT_MAX_DELAY_MS`).
- The docs do not say if Knock closes an open socket when its token expires.

For Cadence: the prototype signs tokens with `expiresInSeconds: 3600` and no grants (`app/lib/knock.prototype.server.ts` on `prototype/notification-feed`). We need a server endpoint (loader or action) that returns a new token for the session user. `onUserTokenExpiring` calls it.

## 3. Headless, realtime-only use

### Option A (recommended): SDK, socket only

```ts
const knock = new Knock(publicKey);
knock.authenticate({ id: userId }, token, {
  identificationStrategy: "skip",            // important, see below
  onUserTokenExpiring: () => fetchNewTokenFromCadence(),
});
const feed = knock.feeds.initialize(channelId, { archived: "exclude" });
feed.on("items.received.realtime", ({ items, metadata }) => { /* update our state */ });
feed.listenForUpdates();
// cleanup: feed.dispose(); knock.logout();
```

Rules so that the SDK stays read-only:

- Pass `identificationStrategy: "skip"`. Without it, `authenticate({ id })` calls `knock.user.identify(...)`, which is a **write** (`PUT` user) from the browser ([`knock.ts`](https://github.com/knocklabs/javascript/blob/main/packages/client/src/knock.ts)).
- Never call `feed.markAs*` or `markAll*`. These use `knock.messages.batchUpdateStatuses` and the bulk channel endpoints ([`feed.ts`](https://github.com/knocklabs/javascript/blob/main/packages/client/src/clients/feed/feed.ts) `makeStatusUpdate`, `makeBulkStatusUpdate`). Those are the batch endpoints that leaked other users' data in our spike. Mark read/seen stays in the Cadence server action.
- The SDK does nothing by itself except: open the socket, join the channel, and fetch the feed when `new-message` arrives. It creates a `BroadcastChannel` but only listens on it if `__experimentalCrossBrowserUpdates` is on.
- Optional hardening: sign the browser token with `explicit_grants: true` and only `user/feed_read`. Then the browser token cannot write at all ([security docs](https://docs.knock.app/in-app-ui/security-and-authentication#limiting-access-to-specific-resources)). The docs do not say which grant `POST /v1/sockets/connect` needs. Test it before you depend on it.

Two ways to use the event:

- **A1 (fewer requests):** take `items` and `metadata` from `items.received.realtime` and merge them into our list. The SDK already fetched them with the same token.
- **A2 (simpler):** on any feed store change, call our own provider refetch of page 1. This costs one extra feed request per new message. That is fine at our volume.

All of this sits in one browser module behind the Cadence provider interface (for example `subscribe(onChange): unsubscribe`). The rest of the app does not import `@knocklabs/client`.

### Option B: own Phoenix client, no SDK

It is possible: `POST /v1/sockets/connect`, then a `phoenix` `Socket` on the signed URL with `api_key` and `user_token`, then join `feeds:<channel>:<user>` with `{ [refId]: filters }`, then listen for `new-message` and check `attn`. This saves about 23 KB gzip.

We do **not** recommend it. `POST /v1/sockets/connect`, the join params, and the `attn` field are not in the public API reference. They are internal to the SDK and changed in 0.23.0. We would also need to write the reconnect backoff, the page-visibility logic, and the token refresh ourselves.

## 4. Cost

### Bundle size

| What | Minified | Gzip | Source |
| --- | --- | --- | --- |
| `@knocklabs/client@0.23.1` (whole package) | 118.0 KB | **33.5 KB** | [bundlephobia](https://bundlephobia.com/package/@knocklabs/client@0.23.1) |
| `Knock` + `feeds.initialize` + `listenForUpdates` (esbuild, tree-shaken, our measurement) | 100.8 KB | **29.5 KB** | measured locally |
| `phoenix@1.8.9` only (Option B, our measurement) | 22.3 KB | **6.9 KB** | measured locally |

Dependencies: `phoenix`, `@tanstack/store`, `eventemitter2`, `nanoid`, `urlpattern-polyfill`, `@babel/runtime` ([npm](https://www.npmjs.com/package/@knocklabs/client)). Load the module lazily (dynamic `import()` after hydration), so it is not in the first page load.

### Plan limits

- The pricing page lists, for the Free plan: "up to 10,000" messages per month, "We don't hard cap your messages", unlimited feeds per recipient and unlimited feed retention ([pricing](https://knock.app/pricing)).
- The pricing page and the docs say **nothing** about limits on realtime connections or concurrent sockets. We found no such limit.
- Rate limits are the same on all plans: "Knock does not have separate rate limit tiers for different accounts or pricing plans." ([rate limits](https://docs.knock.app/api-reference/overview/rate-limits)).

### Connection behaviour that reduces load

- One socket per `Knock` instance. All feeds share it ([`socket-manager.ts`](https://github.com/knocklabs/javascript/blob/main/packages/client/src/clients/feed/socket-manager.ts)).
- The socket disconnects 30 s after the tab becomes hidden and reconnects when it becomes visible ([`pageVisibility.ts`](https://github.com/knocklabs/javascript/blob/main/packages/client/src/pageVisibility.ts)). Events that arrive while hidden are lost, so refetch on focus.
- Reconnect uses exponential backoff with full jitter (1 s base, 10 min cap). An `online` event triggers one immediate try ([`api.ts`](https://github.com/knocklabs/javascript/blob/main/packages/client/src/api.ts)).
- CSP must permit `wss://*.knock.app` and `https://*.knock.app` in `connect-src` ([security docs](https://docs.knock.app/in-app-ui/security-and-authentication#errors-establishing-a-real-time-socket-connection)).

## 5. Polling fallback and rate limits

- `GET /v1/users/{user_id}/feeds/{id}` is **Rate limit tier 2**. "This endpoint's rate limit is always scoped per-user and per-environment." ([list feed items](https://docs.knock.app/api-reference/users/feeds/list_items)).
- Tier 2 = **5 requests / second** ([rate limits](https://docs.knock.app/api-reference/overview/rate-limits)). Over the limit, Knock returns `429 Too Many Requests`. The SDK's REST client retries 429 and 5xx up to 3 times and honours `Retry-After` if it is present ([`api.ts`](https://github.com/knocklabs/javascript/blob/main/packages/client/src/api.ts)).
- Budget per user: tabs × (1 / interval). A 10 s poll = 0.1 req/s per tab. Even 5 open tabs at a 5 s poll = 1 req/s, which is 20% of the limit. The rate limit does not stop us. Latency is the real cost.
- Feed reads are not billed. Pricing counts messages sent ([pricing](https://knock.app/pricing)).

Recommended intervals:

| Mode | Interval |
| --- | --- |
| With the socket (Option A) | Refetch on window focus + every **60 s** while visible, as a safety net for read/seen changes from other tabs and missed events. |
| Polling only (socket not used or not connected) | **10 s** while visible (current prototype), 5 s is acceptable. Stop when hidden, refetch on focus. |

## Open questions

These need a live test against the Knock Development environment. We wrote a probe for them, but it was not run in this session (no permission to call the live API).

1. Does `POST /v1/sockets/connect` reject a request without a token, and with an expired token, when enhanced security is on? (Expected: yes, 401.)
2. Does a join to `feeds:<channel>:<other_user>` with user A's token fail? (Expected: yes.)
3. What is the real latency from workflow trigger to `new-message`? The docs say "Might be throttled". The ~1 s target is not proven.
4. Does Knock close an open socket when its token expires, or does it stay open until the next reconnect?
5. Does a token with `explicit_grants: true` and only `user/feed_read` still get a socket URL?

## Decisions this surfaces

- **Add `@knocklabs/client` as a browser dependency**, used only in one module behind the Cadence provider interface, socket only. Record this as an ADR: "Knock browser SDK is realtime-only. All writes go through Cadence server actions."
- **Add a token-refresh endpoint** that signs a new Knock user token for the session user.
- **Consider `explicit_grants` with `user/feed_read` only** for browser tokens, after open question 5 is answered.
- **Add Knock hosts to the CSP** if Cadence sets one.
