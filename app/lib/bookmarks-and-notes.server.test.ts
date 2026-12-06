import { describe, it, expect, beforeEach } from "vitest";
import {
  createTestDb,
  seedBaseData,
  seedModuleWithLessons,
  seedPurchase,
  seedUser,
  type TestDb,
} from "~/test/setup";
import { UserRole } from "~/db/schema";
import {
  getNote,
  isBookmarked,
  listBookmarksNewestFirst,
  listNotesLastEditedFirst,
  saveNote,
  toggleBookmark,
} from "./bookmarks-and-notes.server";
import { enrollStudentInTransaction } from "./enrollments.server";
import { approveRefundRequest, raiseRefundRequest } from "./refunds.server";
import { fakeNotifications } from "./notifications.fake.server";

const NOW = new Date(2026, 9, 6, 12, 0, 0);
const LATER = new Date(2026, 9, 6, 13, 0, 0);
const LATEST = new Date(2026, 9, 6, 14, 0, 0);

let db: TestDb;
let base: ReturnType<typeof seedBaseData>;
let lessonIds: number[];

beforeEach(() => {
  db = createTestDb();
  base = seedBaseData(db);
  lessonIds = seedModuleWithLessons(db, base.course.id, 2);
});

describe("toggling a Bookmark", () => {
  it("adds a Bookmark, then removes it on the next toggle", () => {
    expect(toggleBookmark(db, base.user.id, lessonIds[0], NOW)).toEqual({
      bookmarked: true,
    });
    expect(isBookmarked(db, base.user.id, lessonIds[0])).toBe(true);

    expect(toggleBookmark(db, base.user.id, lessonIds[0], LATER)).toEqual({
      bookmarked: false,
    });
    expect(isBookmarked(db, base.user.id, lessonIds[0])).toBe(false);
  });

  it("never leaves two Bookmarks on one Lesson", () => {
    toggleBookmark(db, base.user.id, lessonIds[0], NOW);
    toggleBookmark(db, base.user.id, lessonIds[0], LATER);
    toggleBookmark(db, base.user.id, lessonIds[0], LATEST);

    expect(listBookmarksNewestFirst(db, base.user.id)).toHaveLength(1);
  });
});

describe("saving a Note", () => {
  it("creates the Note with the body trimmed", () => {
    expect(
      saveNote(db, base.user.id, lessonIds[0], "  # not a heading  ", NOW)
    ).toEqual({
      ok: true,
      note: { body: "# not a heading", updatedAt: NOW.toISOString() },
    });
  });

  it("replaces the body and moves the last-edited time on", () => {
    saveNote(db, base.user.id, lessonIds[0], "First draft", NOW);
    saveNote(db, base.user.id, lessonIds[0], "Second draft", LATER);

    expect(getNote(db, base.user.id, lessonIds[0])).toMatchObject({
      body: "Second draft",
      updatedAt: LATER.toISOString(),
    });
    expect(listNotesLastEditedFirst(db, base.user.id)).toHaveLength(1);
  });

  it("keeps the creation time on a re-save", () => {
    saveNote(db, base.user.id, lessonIds[0], "First draft", NOW);
    saveNote(db, base.user.id, lessonIds[0], "Second draft", LATER);

    expect(getNote(db, base.user.id, lessonIds[0])?.createdAt).toBe(
      NOW.toISOString()
    );
  });

  it("accepts a Note of exactly 2000 characters", () => {
    expect(
      saveNote(db, base.user.id, lessonIds[0], "a".repeat(2000), NOW).ok
    ).toBe(true);
  });

  it("refuses a Note over 2000 characters", () => {
    expect(
      saveNote(db, base.user.id, lessonIds[0], "a".repeat(2001), NOW)
    ).toEqual({ ok: false, error: "A note must be 2000 characters or fewer." });
    expect(getNote(db, base.user.id, lessonIds[0])).toBeUndefined();
  });

  it("refuses an empty Note", () => {
    expect(saveNote(db, base.user.id, lessonIds[0], "   ", NOW).ok).toBe(false);
  });
});

describe("the Saved lists", () => {
  it("hold only the Student's own rows, newest first, with Lesson and Course", () => {
    const other = seedUser(db, "Olive");
    toggleBookmark(db, base.user.id, lessonIds[0], NOW);
    toggleBookmark(db, base.user.id, lessonIds[1], LATER);
    toggleBookmark(db, other.id, lessonIds[0], LATEST);

    saveNote(db, base.user.id, lessonIds[1], "Older note", NOW);
    saveNote(db, base.user.id, lessonIds[0], "Newer note", LATER);
    saveNote(db, other.id, lessonIds[0], "Someone else's note", LATEST);

    expect(listBookmarksNewestFirst(db, base.user.id)).toEqual([
      expect.objectContaining({
        lessonId: lessonIds[1],
        lessonTitle: "Lesson 2",
        courseTitle: "Test Course",
        courseSlug: "test-course",
      }),
      expect.objectContaining({ lessonId: lessonIds[0] }),
    ]);

    expect(listNotesLastEditedFirst(db, base.user.id)).toEqual([
      expect.objectContaining({
        body: "Newer note",
        lessonTitle: "Lesson 1",
        courseTitle: "Test Course",
      }),
      expect.objectContaining({ body: "Older note" }),
    ]);
  });
});

describe("approving a Refund", () => {
  it("keeps the Student's Bookmarks and Notes", async () => {
    const admin = seedUser(db, "Pat", UserRole.Admin);
    const purchase = seedPurchase(
      db,
      base.user.id,
      base.course.id,
      new Date(2026, 9, 3)
    );
    enrollStudentInTransaction(db, base.user.id, base.course.id, NOW);

    toggleBookmark(db, base.user.id, lessonIds[0], NOW);
    saveNote(db, base.user.id, lessonIds[0], "Keep me", NOW);

    const notifications = fakeNotifications();
    const raised = await raiseRefundRequest(
      db,
      purchase.id,
      base.user.id,
      "It was not what I expected.",
      NOW,
      notifications
    );
    if (!raised.ok) throw new Error(raised.error);
    const approved = await approveRefundRequest(
      db,
      raised.refundRequestId,
      admin.id,
      null,
      NOW,
      notifications
    );
    expect(approved.ok).toBe(true);

    expect(isBookmarked(db, base.user.id, lessonIds[0])).toBe(true);
    expect(getNote(db, base.user.id, lessonIds[0])?.body).toBe("Keep me");
  });
});
