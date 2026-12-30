import { describe, it, expect, beforeEach } from "vitest";
import * as schema from "~/db/schema";
import { UserRole } from "~/db/schema";
import { markdown } from "~/lib/text";
import { setUp } from "./fixtures";

let t: ReturnType<typeof setUp>;
let lessonId: number;
let minute = 0;

beforeEach(() => {
  t = setUp();
  lessonId = t.addLesson(t.addModule("Basics", 1).id, 1).id;
  minute = 0;
});

function post(
  userId: number,
  body: string,
  extra: Partial<typeof schema.comments.$inferInsert> = {}
) {
  minute += 1;
  return t.db
    .insert(schema.comments)
    .values({
      lessonId,
      userId,
      body: markdown(body),
      createdAt: new Date(2026, 0, 1, 12, minute).toISOString(),
      ...extra,
    })
    .returning()
    .get();
}

describe("getRenderedThread", () => {
  it("is empty for a lesson nobody has commented on", async () => {
    expect(await t.page.getRenderedThread(lessonId)).toEqual([]);
  });

  it("is empty for a lesson that does not exist", async () => {
    expect(await t.page.getRenderedThread(9999)).toEqual([]);
  });

  it("nests replies under their question, oldest first, with rendered bodies", async () => {
    const question = post(t.base.user.id, "How do **generics** work?");
    const answer = post(t.base.instructor.id, "Like this", {
      parentId: question.id,
    });
    const later = post(t.base.user.id, "Another question");

    const thread = await t.page.getRenderedThread(lessonId);

    expect(thread.map((c) => c.id)).toEqual([question.id, later.id]);
    expect(thread[0]).toMatchObject({
      id: question.id,
      deleted: false,
      editedAt: null,
      author: {
        id: t.base.user.id,
        name: "Test User",
        isInstructor: false,
        isPlatformAdmin: false,
      },
    });
    expect(thread[0].bodyHtml).toContain("<strong>generics</strong>");
    expect(thread[0].replies).toHaveLength(1);
    expect(thread[0].replies[0]).toMatchObject({
      id: answer.id,
      author: { isInstructor: true },
      replies: [],
    });
    expect(thread[0].replies[0].bodyHtml).toContain("Like this");
  });

  it("flags a Platform Admin's post", async () => {
    const admin = t.db
      .insert(schema.users)
      .values({
        name: "Admin",
        email: "admin@example.com",
        role: UserRole.Admin,
      })
      .returning()
      .get();
    post(admin.id, "Hello");

    const [comment] = await t.page.getRenderedThread(lessonId);
    expect(comment.author.isPlatformAdmin).toBe(true);
  });

  it("keeps the edited time of an edited post", async () => {
    post(t.base.user.id, "Edited", { editedAt: "2026-01-02T00:00:00.000Z" });
    const [comment] = await t.page.getRenderedThread(lessonId);
    expect(comment.editedAt).toBe("2026-01-02T00:00:00.000Z");
  });

  it("blanks a deleted question that still has replies", async () => {
    const question = post(t.base.user.id, "Secret", {
      deletedAt: "2026-01-02T00:00:00.000Z",
      editedAt: "2026-01-01T13:00:00.000Z",
    });
    post(t.base.instructor.id, "Reply", { parentId: question.id });

    const [comment] = await t.page.getRenderedThread(lessonId);
    expect(comment).toMatchObject({
      deleted: true,
      body: "",
      bodyHtml: "",
      editedAt: null,
    });
    expect(comment.replies).toHaveLength(1);
  });

  it("drops a deleted question with no replies left, and deleted replies", async () => {
    const question = post(t.base.user.id, "Gone", {
      deletedAt: "2026-01-02T00:00:00.000Z",
    });
    post(t.base.instructor.id, "Also gone", {
      parentId: question.id,
      deletedAt: "2026-01-02T00:00:00.000Z",
    });
    const kept = post(t.base.user.id, "Kept");
    post(t.base.instructor.id, "Deleted reply", {
      parentId: kept.id,
      deletedAt: "2026-01-02T00:00:00.000Z",
    });

    const thread = await t.page.getRenderedThread(lessonId);
    expect(thread.map((c) => c.id)).toEqual([kept.id]);
    expect(thread[0].replies).toEqual([]);
  });
});

describe("findLessonComment", () => {
  it("finds a comment on this lesson", () => {
    const comment = post(t.base.user.id, "Hi");
    expect(t.page.findLessonComment(comment.id, lessonId)?.id).toBe(comment.id);
  });

  it("does not find a comment on another lesson", () => {
    const comment = post(t.base.user.id, "Hi");
    const otherLesson = t.addLesson(t.addModule("Other", 2).id, 1).id;
    expect(t.page.findLessonComment(comment.id, otherLesson)).toBeUndefined();
    expect(t.page.findLessonComment(9999, lessonId)).toBeUndefined();
  });
});
