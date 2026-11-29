// PROTOTYPE — "What does the Notification Feed look like in Cadence?"
// Three variants of the Notification Feed on the real app shell, switchable
// with ?variant=A|B|C and the floating bar. Branch prototype/notification-feed
// only. Never merge.
//
//   A  Bell popover   — bell in the sidebar header, badge = UNSEEN count (A2, A3 = paging variants of A),
//                       opening marks all seen, a row stays unread until clicked.
//   B  Inbox page     — "Notifications" sidebar item, badge = UNREAD count,
//                       full /notifications page, explicit read/unread/archive.
//   C  Right drawer   — bell top-right of the page, a dot only (no number),
//                       drawer with Unread/All tabs, grouped by course, "Done" archives.
//
// Real Knock items: discussion-reply, new-enrollment (fire them from the bar).
// Other catalogue entries are in-memory stubs (marked "stub").
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Link, NavLink, useNavigate, useSearchParams } from "react-router";
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Archive,
  MailOpen,
  Mail,
  MessageCircleQuestion,
  MessageSquare,
  Receipt,
  Settings,
  UserPlus,
  UsersRound,
  X,
  XCircle,
} from "lucide-react";
import { cn } from "~/lib/utils";
import { UserAvatar } from "~/components/user-avatar";

// ---------------------------------------------------------------- data ----

export type FeedConfig = {
  knockUserId: string;
  token: string;
  publicApiKey: string;
  feedChannelId: string;
  stubs: StubItem[];
};
type StubItem = {
  id: string;
  type: string;
  actor: { name: string; avatarUrl: string | null } | null;
  data: Record<string, string>;
  insertedAt: string;
  readAt: string | null;
  seenAt: string | null;
};
export type Item = StubItem & { source: "knock" | "stub"; archived?: boolean };
type Op = "read" | "seen" | "unread" | "archive";

type KnockEntry = {
  id: string;
  source: { key: string };
  actors: { name?: string; avatar?: string }[];
  data: Record<string, string>;
  inserted_at: string;
  read_at: string | null;
  seen_at: string | null;
};

const API = "https://api.knock.app/v1";

type Status = "all" | "unread";
type Ctx = {
  items: Item[];
  unread: number;
  unseen: number;
  total: number;
  hasMore: boolean;
  loadingMore: boolean;
  loadMore: () => void;
  status: Status;
  setStatus: (s: Status) => void;
  mark: (op: Op, ids: string[]) => void;
  markAll: (op: "seen" | "read") => void;
  reload: () => void;
  variant: Variant;
};
const FeedContext = createContext<Ctx | null>(null);
export const useFeed = () => useContext(FeedContext)!;

const PAGE_SIZE = 20;
type Meta = { unread_count: number; unseen_count: number; total_count: number };

const toItem = (e: KnockEntry): Item => ({
  id: e.id,
  source: "knock",
  type: e.source.key,
  actor: e.actors[0]?.name
    ? { name: e.actors[0].name, avatarUrl: e.actors[0].avatar ?? null }
    : null,
  data: e.data ?? {},
  insertedAt: e.inserted_at,
  readAt: e.read_at,
  seenAt: e.seen_at,
});

export function NotificationFeedProvider({
  config,
  children,
}: {
  config: FeedConfig;
  children: ReactNode;
}) {
  const variant = useVariant();
  const [status, setStatus] = useState<Status>("all");
  const [knockItems, setKnockItems] = useState<Item[]>([]);
  const [after, setAfter] = useState<string | null>(null);
  const [meta, setMeta] = useState<Meta>({ unread_count: 0, unseen_count: 0, total_count: 0 });
  const [loadingMore, setLoadingMore] = useState(false);
  const [stubs, setStubs] = useState<Item[]>(() =>
    config.stubs.map((s) => ({ ...s, source: "stub" as const }))
  );

  useEffect(() => {
    setStubs(config.stubs.map((s) => ({ ...s, source: "stub" as const })));
  }, [config.knockUserId]); // eslint-disable-line react-hooks/exhaustive-deps

  // The browser only READS the feed, with the server-signed user token.
  const fetchPage = useCallback(
    async (cursor: string | null) => {
      const q = new URLSearchParams({ page_size: String(PAGE_SIZE), status });
      if (cursor) q.set("after", cursor);
      const res = await fetch(
        `${API}/users/${config.knockUserId}/feeds/${config.feedChannelId}?${q}`,
        {
          headers: {
            Authorization: `Bearer ${config.publicApiKey}`,
            "X-Knock-User-Token": config.token,
          },
        }
      );
      if (!res.ok) return null;
      return (await res.json()) as {
        entries: KnockEntry[];
        meta: Meta;
        page_info: { after: string | null };
      };
    },
    [config, status]
  );

  // Poll the FIRST page only and merge it in: new items go on top, loaded
  // items get fresh state, older pages already loaded stay.
  const firstLoad = useRef(true);
  const reload = useCallback(async () => {
    const b = await fetchPage(null);
    if (!b) return;
    setMeta(b.meta);
    const fresh = b.entries.map(toItem);
    setKnockItems((old) => {
      if (firstLoad.current) {
        firstLoad.current = false;
        setAfter(b.page_info.after);
        return fresh;
      }
      const ids = new Set(fresh.map((i) => i.id));
      return [...fresh, ...old.filter((i) => !ids.has(i.id))];
    });
  }, [fetchPage]);

  useEffect(() => {
    firstLoad.current = true;
    setKnockItems([]);
    setAfter(null);
    reload();
    // Headless API: no websocket here, so poll (and reload on focus).
    const t = setInterval(reload, 10_000);
    window.addEventListener("focus", reload);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", reload);
    };
  }, [reload]);

  const loadMore = useCallback(async () => {
    if (!after || loadingMore) return;
    setLoadingMore(true);
    const b = await fetchPage(after);
    if (b) {
      setKnockItems((old) => {
        const ids = new Set(old.map((i) => i.id));
        return [...old, ...b.entries.map(toItem).filter((i) => !ids.has(i.id))];
      });
      setAfter(b.page_info.after);
      setMeta(b.meta);
    }
    setLoadingMore(false);
  }, [after, loadingMore, fetchPage]);

  const post = (fields: Record<string, string>) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) form.set(k, v);
    return fetch("/api/notifications-prototype", { method: "POST", body: form });
  };

  const mark = useCallback(
    (op: Op, ids: string[]) => {
      const now = new Date().toISOString();
      const apply = (i: Item): Item => {
        if (!ids.includes(i.id)) return i;
        if (op === "read") return { ...i, readAt: i.readAt ?? now, seenAt: i.seenAt ?? now };
        if (op === "seen") return { ...i, seenAt: i.seenAt ?? now };
        if (op === "unread") return { ...i, readAt: null };
        return { ...i, archived: true };
      };
      setStubs((s) => s.map(apply));
      setKnockItems((s) => s.map(apply));
      const knockIds = ids.filter((id) => !id.startsWith("stub-"));
      if (knockIds.length === 0) return;
      // Writes go through Cadence's server, never straight to Knock.
      post({ intent: op, ids: knockIds.join(",") }).then(reload);
    },
    [reload]
  );

  // "All" means all of the user's messages, not just the loaded pages, so it
  // is one server-side bulk operation (async in Knock; we update optimistically).
  const markAll = useCallback(
    (op: "seen" | "read") => {
      const now = new Date().toISOString();
      const apply = (i: Item): Item =>
        op === "seen"
          ? { ...i, seenAt: i.seenAt ?? now }
          : { ...i, readAt: i.readAt ?? now, seenAt: i.seenAt ?? now };
      setStubs((s) => s.map(apply));
      setKnockItems((s) => s.map(apply));
      setMeta((m) =>
        op === "seen" ? { ...m, unseen_count: 0 } : { ...m, unseen_count: 0, unread_count: 0 }
      );
      post({ intent: op === "seen" ? "all-seen" : "all-read" }).then(() =>
        setTimeout(reload, 3000)
      );
    },
    [reload]
  );

  const visibleStubs = stubs.filter((i) => !i.archived && (status === "all" || !i.readAt));
  const items = useMemo(
    () =>
      [...knockItems.filter((i) => !i.archived), ...visibleStubs].sort((a, b) =>
        b.insertedAt.localeCompare(a.insertedAt)
      ),
    [knockItems, visibleStubs]
  );
  // Counts come from Knock's meta (true totals), not from the loaded pages.
  const stubUnread = stubs.filter((i) => !i.archived && !i.readAt).length;
  const stubUnseen = stubs.filter((i) => !i.archived && !i.seenAt).length;
  const unread = meta.unread_count + stubUnread;
  const unseen = meta.unseen_count + stubUnseen;
  const total = (status === "all" ? meta.total_count : meta.unread_count) + visibleStubs.length;

  return (
    <FeedContext.Provider
      value={{
        items, unread, unseen, total, hasMore: !!after, loadingMore, loadMore,
        status, setStatus, mark, markAll, reload, variant,
      }}
    >
      {children}
    </FeedContext.Provider>
  );
}

// ------------------------------------------------------------- copy ----

const TYPE_META: Record<string, { icon: typeof Bell; tint: string; label: string }> = {
  "discussion-reply": { icon: MessageSquare, tint: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300", label: "Discussion" },
  "discussion-question": { icon: MessageCircleQuestion, tint: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300", label: "Discussion" },
  "new-enrollment": { icon: UserPlus, tint: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", label: "Enrollment" },
  "refund-approved": { icon: CheckCircle2, tint: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", label: "Refund" },
  "refund-declined": { icon: XCircle, tint: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300", label: "Refund" },
  "refund-requested": { icon: Receipt, tint: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300", label: "Refund" },
  "seat-claimed": { icon: UsersRound, tint: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300", label: "Team" },
};
const metaFor = (t: string) =>
  TYPE_META[t] ?? { icon: Bell, tint: "bg-muted text-muted-foreground", label: t };

/** Cadence renders the copy from the trigger `data`, not Knock's templates. */
function Headline({ item }: { item: Item }) {
  const a = <b className="font-semibold">{item.actor?.name ?? "Someone"}</b>;
  const d = item.data;
  const em = (s?: string) => <span className="font-medium">{s}</span>;
  switch (item.type) {
    case "discussion-reply":
      return <>{a} replied to your question in {em(d.lesson_title)}</>;
    case "discussion-question":
      return <>{a} asked a question in {em(d.lesson_title)}</>;
    case "new-enrollment":
      return <>{a} enrolled in {em(d.course_title)}</>;
    case "refund-approved":
      return <>Your Refund Request for {em(d.course_title)} was approved</>;
    case "refund-declined":
      return <>Your Refund Request for {em(d.course_title)} was declined. You can ask again.</>;
    case "refund-requested":
      return <>{a} asked for a {d.amount} refund on {em(d.course_title)}</>;
    case "seat-claimed":
      return <>{a} claimed a Seat on {em(d.course_title)} · {d.seats_left} Seats left</>;
    default:
      return <>{item.type}</>;
  }
}
const excerptOf = (i: Item) => i.data.reply_excerpt ?? i.data.excerpt ?? i.data.note;

function timeAgo(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
}

function StubTag({ item }: { item: Item }) {
  return item.source === "stub" ? (
    <span className="rounded border border-dashed px-1 text-[10px] text-muted-foreground">stub</span>
  ) : null;
}

function useOpenItem(onDone?: () => void) {
  const { mark } = useFeed();
  const navigate = useNavigate();
  return (item: Item) => {
    mark("read", [item.id]);
    onDone?.();
    if (item.data.url) navigate(item.data.url);
  };
}

// ----------------------------------------------------- A: bell popover ----
// A, A2 and A3 share the bell and the popover shell. They differ in how the
// list behaves past the first page:
//   A   "Load more" button (cursor pagination, 20 per page)
//   A2  Unread/All tabs + infinite scroll + sticky day headers
//   A3  Peek of the 8 newest, no paging in the popover; "See all" → full page

function useBellPopover() {
  const { markAll, unseen } = useFeed();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    // Opening marks ALL seen (server-side bulk, not just the loaded page):
    // the badge clears, rows stay unread.
    if (unseen > 0) markAll("seen");
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return { open, setOpen, ref };
}

function BellShell({
  children,
  header,
  footer,
}: {
  children: (close: () => void) => ReactNode;
  header?: ReactNode;
  footer?: (close: () => void) => ReactNode;
}) {
  const { unseen, unread, markAll } = useFeed();
  const { open, setOpen, ref } = useBellPopover();
  const close = () => setOpen(false);
  return (
    <div ref={ref} className="relative ml-auto">
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-md p-1.5 text-sidebar-foreground/70 hover:bg-sidebar-accent"
        title="Notifications"
      >
        <Bell className="size-5" />
        {unseen > 0 && (
          <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-rose-600 px-1 text-center text-[10px] font-bold leading-4 text-white">
            {unseen > 9 ? "9+" : unseen}
          </span>
        )}
      </button>
      {open && (
        <div className="fixed left-56 top-2 z-40 ml-2 flex max-h-[70vh] w-96 flex-col overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-xl">
          <div className="flex items-center justify-between border-b px-4 py-2.5">
            <span className="font-semibold">Notifications</span>
            <button
              disabled={unread === 0}
              onClick={() => markAll("read")}
              className="text-xs text-primary hover:underline disabled:text-muted-foreground disabled:no-underline"
            >
              Mark all as read
            </button>
          </div>
          {header}
          <div className="flex-1 overflow-y-auto">{children(close)}</div>
          {footer?.(close)}
          <Link
            to="/settings"
            onClick={close}
            className="flex items-center gap-2 border-t px-4 py-2 text-xs text-muted-foreground hover:bg-accent"
          >
            <Settings className="size-3.5" /> Notification preferences
          </Link>
        </div>
      )}
    </div>
  );
}

function ARow({
  item,
  onOpen,
  quickRead,
}: {
  item: Item;
  onOpen: (i: Item) => void;
  quickRead?: boolean;
}) {
  const { mark } = useFeed();
  return (
    <div
      className={cn(
        "group relative flex w-full gap-3 border-b px-4 py-3 text-left text-sm last:border-0 hover:bg-accent",
        !item.readAt && "bg-primary/5"
      )}
    >
      <button onClick={() => onOpen(item)} className="absolute inset-0" aria-label="Open" />
      {item.actor ? (
        <UserAvatar name={item.actor.name} avatarUrl={item.actor.avatarUrl} className="shrink-0" />
      ) : (
        <TypeIcon type={item.type} />
      )}
      <div className="min-w-0 flex-1">
        <div className="leading-snug"><Headline item={item} /></div>
        {excerptOf(item) && (
          <div className="mt-0.5 truncate text-xs text-muted-foreground">“{excerptOf(item)}”</div>
        )}
        <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
          {timeAgo(item.insertedAt)} <StubTag item={item} />
        </div>
      </div>
      {quickRead && !item.readAt ? (
        <button
          title="Mark as read"
          onClick={() => mark("read", [item.id])}
          className="relative z-10 size-6 shrink-0 rounded-full text-muted-foreground hover:bg-background hover:text-foreground"
        >
          <span className="block size-2 translate-x-2 rounded-full bg-primary group-hover:hidden" />
          <CheckCheck className="hidden size-4 translate-x-1 group-hover:block" />
        </button>
      ) : (
        !item.readAt && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
      )}
    </div>
  );
}

function useResetStatus(s: "all" | "unread") {
  const { setStatus } = useFeed();
  useEffect(() => {
    setStatus(s);
    return () => setStatus("all");
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

export function VariantABell() {
  const { items, total, hasMore, loadMore, loadingMore } = useFeed();
  useResetStatus("all");
  const openItem = useOpenItem();
  return (
    <BellShell
      footer={() =>
        items.length > 0 && (
          <div className="flex items-center justify-between border-t px-4 py-2 text-xs text-muted-foreground">
            <span>Showing {items.length} of {total}</span>
            {hasMore && (
              <button onClick={loadMore} disabled={loadingMore} className="font-medium text-primary hover:underline">
                {loadingMore ? "Loading…" : "Load 20 more"}
              </button>
            )}
          </div>
        )
      }
    >
      {(close) =>
        items.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">You're all caught up.</p>
        ) : (
          items.map((item) => (
            <ARow key={item.id} item={item} onOpen={(i) => { close(); openItem(i); }} />
          ))
        )
      }
    </BellShell>
  );
}

function Sentinel({ onVisible }: { onVisible: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => es[0].isIntersecting && onVisible(), {
      rootMargin: "200px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [onVisible]);
  return <div ref={ref} className="h-px" />;
}

export function VariantA2Bell() {
  const { items, unread, status, setStatus, hasMore, loadMore, loadingMore } = useFeed();
  useResetStatus("unread");
  const openItem = useOpenItem();
  const groups = ["Today", "Yesterday", "Earlier"]
    .map((g) => ({ g, rows: items.filter((i) => dayGroup(i.insertedAt) === g) }))
    .filter((x) => x.rows.length);
  return (
    <BellShell
      header={
        <div className="flex gap-4 border-b px-4 text-sm">
          {(["unread", "all"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setStatus(t)}
              className={cn(
                "-mb-px border-b-2 py-2 capitalize",
                status === t ? "border-primary font-medium" : "border-transparent text-muted-foreground"
              )}
            >
              {t}
              {t === "unread" && unread > 0 && (
                <span className="ml-1.5 rounded-full bg-muted px-1.5 text-xs">{unread}</span>
              )}
            </button>
          ))}
        </div>
      }
    >
      {(close) => (
        <>
          {items.length === 0 && (
            <p className="p-8 text-center text-sm text-muted-foreground">
              {status === "unread" ? "No unread Notifications." : "You're all caught up."}
            </p>
          )}
          {groups.map(({ g, rows }) => (
            <section key={g}>
              <h4 className="sticky top-0 z-20 border-b bg-popover/95 px-4 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground backdrop-blur">
                {g}
              </h4>
              {rows.map((item) => (
                <ARow key={item.id} item={item} quickRead onOpen={(i) => { close(); openItem(i); }} />
              ))}
            </section>
          ))}
          {hasMore && <Sentinel onVisible={loadMore} />}
          {loadingMore && <p className="py-3 text-center text-xs text-muted-foreground">Loading…</p>}
          {!hasMore && items.length > 0 && (
            <p className="py-3 text-center text-xs text-muted-foreground">That's everything.</p>
          )}
        </>
      )}
    </BellShell>
  );
}

const PEEK = 8;
export function VariantA3Bell() {
  const { items, total } = useFeed();
  useResetStatus("all");
  const openItem = useOpenItem();
  return (
    <BellShell
      footer={(close) => (
        <Link
          to="/notifications?variant=A3"
          onClick={close}
          className="border-t px-4 py-2.5 text-center text-sm font-medium text-primary hover:bg-accent"
        >
          See all notifications ({total})
        </Link>
      )}
    >
      {(close) =>
        items.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">You're all caught up.</p>
        ) : (
          items.slice(0, PEEK).map((item) => (
            <ARow key={item.id} item={item} onOpen={(i) => { close(); openItem(i); }} />
          ))
        )
      }
    </BellShell>
  );
}

function TypeIcon({ type, className }: { type: string; className?: string }) {
  const m = metaFor(type);
  const Icon = m.icon;
  return (
    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", m.tint, className)}>
      <Icon className="size-4" />
    </span>
  );
}

// ------------------------------------------------------ B: inbox page ----

export function VariantBNavItem() {
  const { unread } = useFeed();
  return (
    <NavLink
      to="/notifications?variant=B"
      className={({ isActive }) =>
        cn(
          "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
          isActive
            ? "bg-sidebar-accent text-sidebar-accent-foreground"
            : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        )
      }
    >
      <Bell className="size-4" />
      Notifications
      {unread > 0 && (
        <span className="ml-auto rounded-full bg-primary px-2 text-xs font-semibold leading-5 text-primary-foreground">
          {unread}
        </span>
      )}
    </NavLink>
  );
}

function dayGroup(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return "Earlier";
}

export function VariantBInboxPage() {
  const { items, unread, mark, markAll, hasMore, loadMore, loadingMore, total } = useFeed();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const openItem = useOpenItem();
  const shown = items.filter((i) => filter === "all" || !i.readAt);
  const groups = ["Today", "Yesterday", "Earlier"]
    .map((g) => ({ g, rows: shown.filter((i) => dayGroup(i.insertedAt) === g) }))
    .filter((x) => x.rows.length);

  return (
    <div className="mx-auto max-w-3xl p-6">
      <div className="mb-4 flex items-center gap-3">
        <h1 className="text-2xl font-bold">Notifications</h1>
        <div className="ml-auto flex rounded-md border p-0.5 text-sm">
          {(["all", "unread"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn("rounded px-3 py-1 capitalize", filter === f && "bg-accent font-medium")}
            >
              {f}
              {f === "unread" && unread > 0 && ` (${unread})`}
            </button>
          ))}
        </div>
        <button
          disabled={unread === 0}
          onClick={() => markAll("read")}
          className="flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm hover:bg-accent disabled:opacity-50"
        >
          <CheckCheck className="size-4" /> Mark all as read
        </button>
      </div>
      {groups.length === 0 && (
        <p className="rounded-lg border p-12 text-center text-muted-foreground">
          {filter === "unread" ? "No unread Notifications." : "No Notifications yet."}
        </p>
      )}
      {groups.map(({ g, rows }) => (
        <section key={g} className="mb-6">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{g}</h2>
          <div className="divide-y rounded-lg border">
            {rows.map((item) => (
              <div
                key={item.id}
                className={cn("group flex gap-4 px-4 py-3", !item.readAt && "bg-primary/5")}
              >
                <TypeIcon type={item.type} className="mt-0.5 size-9" />
                <button onClick={() => openItem(item)} className="min-w-0 flex-1 text-left">
                  <div className={cn("text-sm", !item.readAt && "font-medium")}>
                    <Headline item={item} />
                  </div>
                  {excerptOf(item) && (
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{excerptOf(item)}</p>
                  )}
                  <div className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="rounded bg-muted px-1.5 py-0.5">{item.data.course_title}</span>
                    {timeAgo(item.insertedAt)} <StubTag item={item} />
                  </div>
                </button>
                <div className="flex shrink-0 items-start gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                  <IconBtn
                    title={item.readAt ? "Mark as unread" : "Mark as read"}
                    onClick={() => mark(item.readAt ? "unread" : "read", [item.id])}
                  >
                    {item.readAt ? <Mail className="size-4" /> : <MailOpen className="size-4" />}
                  </IconBtn>
                  <IconBtn title="Archive" onClick={() => mark("archive", [item.id])}>
                    <Archive className="size-4" />
                  </IconBtn>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
      {hasMore && <Sentinel onVisible={loadMore} />}
      <p className="py-4 text-center text-xs text-muted-foreground">
        {loadingMore ? "Loading…" : `${items.length} of ${total} loaded${hasMore ? " · scroll for more" : ""}`}
      </p>
    </div>
  );
}

function IconBtn(props: { title: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      title={props.title}
      onClick={props.onClick}
      className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
    >
      {props.children}
    </button>
  );
}

// ---------------------------------------------------- C: right drawer ----

export function VariantCDrawer() {
  const { items, unseen, mark, markAll, hasMore, loadMore } = useFeed();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"unread" | "all">("unread");
  const openItem = useOpenItem(() => setOpen(false));

  useEffect(() => {
    if (!open) return;
    if (unseen > 0) markAll("seen");
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = items.filter((i) => tab === "all" || !i.readAt);
  const byCourse = new Map<string, Item[]>();
  for (const i of shown) {
    const k = i.data.course_title ?? "Other";
    byCourse.set(k, [...(byCourse.get(k) ?? []), i]);
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="Notifications"
        className="fixed right-4 top-3 z-30 rounded-full border bg-background p-2 shadow-sm hover:bg-accent"
      >
        <Bell className="size-5" />
        {unseen > 0 && (
          <span className="absolute right-1.5 top-1.5 size-2.5 rounded-full bg-rose-600 ring-2 ring-background" />
        )}
      </button>
      {open && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/30" onClick={() => setOpen(false)}>
          <aside
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-[440px] flex-col border-l bg-background shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b px-5 py-4">
              <h2 className="text-lg font-semibold">Notifications</h2>
              <div className="ml-4 flex gap-4 text-sm">
                {(["unread", "all"] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTab(t)}
                    className={cn(
                      "border-b-2 pb-0.5 capitalize",
                      tab === t ? "border-primary font-medium" : "border-transparent text-muted-foreground"
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <button onClick={() => setOpen(false)} className="ml-auto rounded p-1 hover:bg-accent">
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1 space-y-6 overflow-y-auto p-5">
              {shown.length === 0 && (
                <p className="pt-16 text-center text-muted-foreground">Nothing new. 🎉</p>
              )}
              {[...byCourse.entries()].map(([course, rows]) => (
                <section key={course}>
                  <h3 className="mb-2 text-sm font-semibold">{course}</h3>
                  <div className="space-y-2">
                    {rows.map((item) => (
                      <div
                        key={item.id}
                        className={cn(
                          "rounded-lg border p-3",
                          !item.readAt ? "border-l-4 border-l-primary" : "opacity-70"
                        )}
                      >
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <TypeIcon type={item.type} className="size-5 [&_svg]:size-3" />
                          {metaFor(item.type).label} · {timeAgo(item.insertedAt)} <StubTag item={item} />
                        </div>
                        <div className="mt-1.5 text-sm"><Headline item={item} /></div>
                        {excerptOf(item) && (
                          <blockquote className="mt-2 border-l-2 pl-3 text-sm italic text-muted-foreground">
                            {excerptOf(item)}
                          </blockquote>
                        )}
                        <div className="mt-3 flex gap-2">
                          <button
                            onClick={() => openItem(item)}
                            className="rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground"
                          >
                            Open
                          </button>
                          <button
                            onClick={() => mark("archive", [item.id])}
                            className="rounded-md border px-3 py-1 text-xs hover:bg-accent"
                          >
                            Done
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
              {hasMore && <Sentinel onVisible={loadMore} />}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}

// ------------------------------------------------------- switcher ----

const VARIANTS = [
  { key: "A", name: "Bell · Load more" },
  { key: "A2", name: "Bell · Tabs + infinite scroll" },
  { key: "A3", name: "Bell · Peek + See all" },
  { key: "B", name: "Inbox page" },
  { key: "C", name: "Right drawer" },
] as const;
export type Variant = (typeof VARIANTS)[number]["key"];

function useVariant(): Variant {
  const [params] = useSearchParams();
  const fromUrl = params.get("variant");
  const [stored, setStored] = useState<Variant>("A");
  useEffect(() => {
    try {
      const s = sessionStorage.getItem("nf-variant");
      if (s) setStored(s as Variant);
    } catch {}
  }, []);
  useEffect(() => {
    if (fromUrl) {
      setStored(fromUrl as Variant);
      try {
        sessionStorage.setItem("nf-variant", fromUrl);
      } catch {}
    }
  }, [fromUrl]);
  return (fromUrl as Variant) ?? stored;
}

export function PrototypeSwitcher() {
  const { variant, items, unread, unseen, reload, total } = useFeed();
  const [, setParams] = useSearchParams();
  const [busy, setBusy] = useState("");
  const idx = VARIANTS.findIndex((v) => v.key === variant);
  const go = useCallback(
    (d: number) => {
      const next = VARIANTS[(idx + d + VARIANTS.length) % VARIANTS.length].key;
      setParams((p) => {
        p.set("variant", next);
        return p;
      }, { replace: true });
    },
    [idx, setParams]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, [contenteditable]")) return;
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  const trigger = async (intent: string) => {
    setBusy(intent);
    const form = new FormData();
    form.set("intent", intent);
    const r = await fetch("/api/notifications-prototype", { method: "POST", body: form });
    const body = await r.json().catch(() => null);
    if (body && !body.ok) alert(body.result);
    setTimeout(() => {
      reload();
      setBusy("");
    }, 3000);
  };

  if (process.env.NODE_ENV === "production") return null;
  return (
    <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-zinc-900 px-2 py-1.5 text-xs text-white shadow-2xl ring-2 ring-amber-400">
      <button onClick={() => go(-1)} className="rounded-full p-1 hover:bg-white/15"><ChevronLeft className="size-4" /></button>
      <span className="min-w-36 text-center font-medium">
        {variant} ({VARIANTS[idx]?.name})
      </span>
      <button onClick={() => go(1)} className="rounded-full p-1 hover:bg-white/15"><ChevronRight className="size-4" /></button>
      <span className="mx-1 h-4 w-px bg-white/30" />
      <span className="tabular-nums text-white/70">
        {items.length}/{total} loaded · {unread} unread · {unseen} unseen
      </span>
      <span className="mx-1 h-4 w-px bg-white/30" />
      <button disabled={!!busy} onClick={() => trigger("trigger-discussion-reply")} className="rounded-full px-2 py-1 hover:bg-white/15 disabled:opacity-50">
        {busy === "trigger-discussion-reply" ? "…" : "+ Reply → me"}
      </button>
      <button disabled={!!busy} onClick={() => trigger("trigger-new-enrollment")} className="rounded-full px-2 py-1 hover:bg-white/15 disabled:opacity-50">
        {busy === "trigger-new-enrollment" ? "…" : "+ Enrollment → me"}
      </button>
      <button disabled={!!busy} onClick={() => trigger("seed-100")} className="rounded-full px-2 py-1 hover:bg-white/15 disabled:opacity-50">
        {busy === "seed-100" ? "seeding…" : "+100 → me"}
      </button>
    </div>
  );
}
