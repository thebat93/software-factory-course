// PROTOTYPE — throwaway spike for "Does Knock hold up against Cadence?".
// Route: /prototype/knock. Lives on the prototype/knock-spike branch only.
import { useCallback, useEffect, useState } from "react";
import { useFetcher } from "react-router";
import type { Route } from "./+types/prototype.knock";
import { requireUserId } from "~/lib/access.server";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader } from "~/components/ui/card";

export async function loader({ request }: Route.LoaderArgs) {
  const k = await import("~/lib/knock.prototype.server");
  const userId = await requireUserId(request);
  const user = k.getUser(userId)!;
  await k.identify(userId);
  const token = await k.signToken(userId);
  const preferences = await k.getPreferences(userId).catch((e) => String(e));
  return {
    user: { id: user.id, name: user.name, role: user.role },
    knockUserId: k.knockUserId(userId),
    token,
    publicApiKey: k.PUBLIC_API_KEY,
    feedChannelId: k.FEED_CHANNEL_ID,
    preferences,
  };
}

export async function action({ request }: Route.ActionArgs) {
  const k = await import("~/lib/knock.prototype.server");
  const userId = await requireUserId(request);
  const intent = String((await request.formData()).get("intent"));
  try {
    switch (intent) {
      case "trigger-discussion-reply":
        return { intent, ok: true, result: await k.triggerDiscussionReply(userId) };
      case "trigger-new-enrollment":
        return { intent, ok: true, result: await k.triggerNewEnrollment(userId) };
      case "opt-in":
        return { intent, ok: true, result: await k.setEnrollmentOptIn(userId, true) };
      case "opt-out":
        return { intent, ok: true, result: await k.setEnrollmentOptIn(userId, false) };
      case "clear-prefs":
        return { intent, ok: true, result: await k.clearPreferences(userId) };
    }
  } catch (e) {
    return { intent, ok: false, result: e instanceof Error ? e.message : String(e) };
  }
  return { intent, ok: false, result: "unknown intent" };
}

type FeedItem = {
  id: string;
  source: { key: string };
  actors: { name?: string }[];
  blocks: { name: string; rendered: string }[];
  read_at: string | null;
  seen_at: string | null;
  inserted_at: string;
  data: Record<string, unknown>;
};
type FeedResponse = {
  entries: FeedItem[];
  meta: { total_count: number; unread_count: number; unseen_count: number };
};

const API = "https://api.knock.app/v1";

function decodeJwt(token: string) {
  try {
    const [h, p] = token.split(".").slice(0, 2).map((s) =>
      JSON.parse(atob(s.replace(/-/g, "+").replace(/_/g, "/")))
    );
    return { header: h, payload: p };
  } catch {
    return null;
  }
}

export default function KnockPrototype({ loaderData }: Route.ComponentProps) {
  const { user, knockUserId, token, publicApiKey, feedChannelId, preferences } =
    loaderData;
  const fetcher = useFetcher<typeof action>();
  const [feed, setFeed] = useState<FeedResponse | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [otherUserId, setOtherUserId] = useState("1");

  const note = (line: string) =>
    setLog((l) => [`${new Date().toLocaleTimeString()}  ${line}`, ...l].slice(0, 30));

  // Headless feed API, called from the browser with the public key plus the
  // server-signed user token, the same way our own Feed UI would call it.
  const call = useCallback(
    async (path: string, init: RequestInit = {}, useToken = true) => {
      const res = await fetch(`${API}${path}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${publicApiKey}`,
          "Content-Type": "application/json",
          ...(useToken ? { "X-Knock-User-Token": token } : {}),
        },
      });
      const body = await res.json().catch(() => null);
      return { status: res.status, body };
    },
    [publicApiKey, token]
  );

  const loadFeed = useCallback(async () => {
    const r = await call(`/users/${knockUserId}/feeds/${feedChannelId}`);
    note(`GET feed (user ${knockUserId}) → ${r.status}`);
    if (r.status === 200) setFeed(r.body);
  }, [call, knockUserId, feedChannelId]);

  useEffect(() => {
    setFeed(null);
    loadFeed();
  }, [loadFeed]);

  useEffect(() => {
    if (fetcher.data) {
      note(`${fetcher.data.intent} → ${fetcher.data.ok ? "ok" : "FAILED"}: ${JSON.stringify(fetcher.data.result).slice(0, 200)}`);
      if (fetcher.data.intent.startsWith("trigger")) setTimeout(loadFeed, 2500);
    }
  }, [fetcher.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const batch = async (op: "read" | "seen" | "unread", ids: string[]) => {
    const r = await call(`/messages/batch/${op}`, {
      method: "POST",
      body: JSON.stringify({ message_ids: ids }),
    });
    note(`POST messages/batch/${op} (${ids.length}) → ${r.status}`);
    loadFeed();
  };

  const probe = async (label: string, path: string, useToken: boolean) => {
    const r = await call(path, {}, useToken);
    note(`${label} → ${r.status} ${r.status === 200 ? "(ALLOWED)" : JSON.stringify(r.body).slice(0, 120)}`);
  };

  const jwt = decodeJwt(token);
  const send = (intent: string) => fetcher.submit({ intent }, { method: "post" });

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-900">
        PROTOTYPE — throwaway Knock spike. It answers one question: does Knock
        hold up against Cadence? Switch users in the DevUI panel and press the
        buttons for each check.
      </div>

      <Card>
        <CardHeader className="font-semibold">
          Current user: {user.name} ({user.role}) — Knock id “{knockUserId}”
        </CardHeader>
        <CardContent className="text-xs">
          <pre className="overflow-x-auto">{JSON.stringify(jwt, null, 2)}</pre>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader className="font-semibold">1 · Signed user tokens</CardHeader>
          <CardContent className="space-y-2">
            <Button size="sm" onClick={() => probe("Own feed WITH token", `/users/${knockUserId}/feeds/${feedChannelId}`, true)}>
              Read my feed with my token
            </Button>
            <Button size="sm" variant="outline" onClick={() => probe("Own feed WITHOUT token", `/users/${knockUserId}/feeds/${feedChannelId}`, false)}>
              Read my feed without a token
            </Button>
            <div className="flex items-center gap-2">
              <input className="w-16 rounded border px-2 py-1 text-sm" value={otherUserId} onChange={(e) => setOtherUserId(e.target.value)} />
              <Button size="sm" variant="outline" onClick={() => probe(`User ${otherUserId}'s feed with MY token`, `/users/${otherUserId}/feeds/${feedChannelId}`, true)}>
                Read another user's feed with my token
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Pass = with token 200; without token and cross-user both rejected
              (needs enhanced security ON).
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="font-semibold">2 · Triggering</CardHeader>
          <CardContent className="space-y-2">
            <Button size="sm" onClick={() => send("trigger-discussion-reply")}>
              Trigger Discussion Reply → me (question author)
            </Button>
            <p className="text-xs text-muted-foreground">
              Uses my latest real Discussion Question. Pass = it shows up in my
              feed below, and not in another user's.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="font-semibold">3 · Headless feed API</CardHeader>
          <CardContent className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={loadFeed}>Reload feed</Button>
              <Button size="sm" variant="outline" disabled={!feed?.entries.length} onClick={() => batch("seen", feed!.entries.map((e) => e.id))}>
                Mark all seen
              </Button>
              <Button size="sm" variant="outline" disabled={!feed?.entries.length} onClick={() => batch("read", feed!.entries.map((e) => e.id))}>
                Mark all read
              </Button>
            </div>
            <p className="text-sm">
              total {feed?.meta.total_count ?? "–"} · unread{" "}
              <b>{feed?.meta.unread_count ?? "–"}</b> · unseen{" "}
              <b>{feed?.meta.unseen_count ?? "–"}</b>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="font-semibold">4 · Preferences (new Enrollment → Instructor)</CardHeader>
          <CardContent className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => send("trigger-new-enrollment")}>Trigger new Enrollment → me</Button>
              <Button size="sm" variant="outline" onClick={() => send("opt-in")}>Opt in</Button>
              <Button size="sm" variant="outline" onClick={() => send("opt-out")}>Opt out</Button>
              <Button size="sm" variant="outline" onClick={() => send("clear-prefs")}>Clear my prefs (env default only)</Button>
            </div>
            <pre className="max-h-40 overflow-auto text-xs">{JSON.stringify(preferences, null, 2)}</pre>
            <p className="text-xs text-muted-foreground">
              Pass = with no user choice nothing arrives; after “Opt in” it
              arrives; after “Opt out” it stops.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="font-semibold">Feed items for {user.name}</CardHeader>
        <CardContent className="space-y-2">
          {feed?.entries.length === 0 && <p className="text-sm text-muted-foreground">Empty.</p>}
          {feed?.entries.map((e) => (
            <div key={e.id} className="flex items-start justify-between gap-4 rounded border p-2 text-sm">
              <div>
                <div className="text-xs text-muted-foreground">
                  {e.source.key} · {e.actors.map((a) => a.name).join(", ")} ·{" "}
                  {new Date(e.inserted_at).toLocaleTimeString()} · {e.read_at ? "read" : "UNREAD"} ·{" "}
                  {e.seen_at ? "seen" : "UNSEEN"}
                </div>
                <div dangerouslySetInnerHTML={{ __html: e.blocks[0]?.rendered ?? "" }} />
                <div className="text-xs text-muted-foreground">{String(e.data.url ?? "")}</div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => batch(e.read_at ? "unread" : "read", [e.id])}>
                {e.read_at ? "Mark unread" : "Mark read"}
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="font-semibold">Log</CardHeader>
        <CardContent>
          <pre className="text-xs">{log.join("\n")}</pre>
        </CardContent>
      </Card>
    </div>
  );
}
