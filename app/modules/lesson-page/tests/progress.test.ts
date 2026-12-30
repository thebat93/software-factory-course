import { describe, it, expect, beforeEach } from "vitest";
import * as schema from "~/db/schema";
import { setUp } from "./fixtures";

const NOW = new Date("2026-03-01T12:00:00.000Z");

let t: ReturnType<typeof setUp>;
let student: { userId: number; courseId: number };

beforeEach(() => {
  t = setUp();
  student = { userId: t.base.user.id, courseId: t.base.course.id };
});

function videoLesson(durationMinutes: number | null = 10) {
  const mod = t.addModule("Basics", 1);
  return t.addLesson(mod.id, 1, {
    videoUrl: "https://youtube.com/watch?v=x",
    durationMinutes,
  });
}

describe("recordLessonView", () => {
  it("marks a first view in progress", () => {
    const mod = t.addModule("Basics", 1);
    const lesson = t.addLesson(mod.id, 1);
    const other = t.addLesson(mod.id, 2);

    const view = t.page.recordLessonView(student, lesson);

    expect(view.lessonStatus).toBe("in_progress");
    expect(view.lessonProgressMap).toEqual({ [lesson.id]: "in_progress" });
    expect(view.lessonProgressMap[other.id]).toBeUndefined();
  });

  it("keeps a completed lesson completed when viewed again", () => {
    const mod = t.addModule("Basics", 1);
    const lesson = t.addLesson(mod.id, 1);
    t.page.markLessonComplete(student.userId, lesson.id, NOW);

    expect(t.page.recordLessonView(student, lesson).lessonStatus).toBe(
      "completed"
    );
  });

  it("reports progress across the course", () => {
    const mod = t.addModule("Basics", 1);
    const done = t.addLesson(mod.id, 1);
    const current = t.addLesson(mod.id, 2);
    t.page.recordLessonView(student, done);
    t.page.markLessonComplete(student.userId, done.id, NOW);

    expect(t.page.recordLessonView(student, current).lessonProgressMap).toEqual(
      {
        [done.id]: "completed",
        [current.id]: "in_progress",
      }
    );
  });

  it("leaves out progress in another course", () => {
    const mod = t.addModule("Basics", 1);
    const lesson = t.addLesson(mod.id, 1);
    const elsewhere = t.addOtherCourse();
    t.page.markLessonComplete(student.userId, elsewhere.id, NOW);

    expect(t.page.recordLessonView(student, lesson).lessonProgressMap).toEqual({
      [lesson.id]: "in_progress",
    });
  });

  it("keeps one progress row per lesson however often it is viewed or completed", () => {
    const mod = t.addModule("Basics", 1);
    const lesson = t.addLesson(mod.id, 1);
    t.page.recordLessonView(student, lesson);
    t.page.recordLessonView(student, lesson);
    t.page.markLessonComplete(student.userId, lesson.id, NOW);
    t.page.markLessonComplete(student.userId, lesson.id, NOW);

    const rows = t.db.select().from(schema.lessonProgress).all();
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("completed");
  });

  it("does not count another Student's progress", () => {
    const mod = t.addModule("Basics", 1);
    const lesson = t.addLesson(mod.id, 1);
    t.page.markLessonComplete(t.base.instructor.id, lesson.id, NOW);

    expect(t.page.recordLessonView(student, lesson).lessonStatus).toBe(
      "in_progress"
    );
  });

  it("resumes the video at the last watched position and reports how far they got", () => {
    const lesson = videoLesson(10);
    t.watch(student.userId, lesson.id, 300);

    const view = t.page.recordLessonView(student, lesson);

    expect(view.lastWatchPosition).toBe(300);
    expect(view.watchProgress).toBe(50);
  });

  it("caps watch progress at 100%", () => {
    const lesson = videoLesson(1);
    t.watch(student.userId, lesson.id, 90);

    expect(t.page.recordLessonView(student, lesson).watchProgress).toBe(100);
  });

  it("reports no watch progress for a video with no duration", () => {
    const lesson = videoLesson(null);
    t.watch(student.userId, lesson.id, 90);

    const view = t.page.recordLessonView(student, lesson);
    expect(view.lastWatchPosition).toBe(90);
    expect(view.watchProgress).toBe(0);
  });

  it("reports no watch state for a lesson without a video", () => {
    const mod = t.addModule("Basics", 1);
    const lesson = t.addLesson(mod.id, 1, { durationMinutes: 10 });
    t.watch(student.userId, lesson.id, 300);

    const view = t.page.recordLessonView(student, lesson);
    expect(view.lastWatchPosition).toBe(0);
    expect(view.watchProgress).toBe(0);
  });
});

describe("markLessonComplete", () => {
  it("completes a lesson that was never viewed", () => {
    const mod = t.addModule("Basics", 1);
    const lesson = t.addLesson(mod.id, 1);

    const progress = t.page.markLessonComplete(student.userId, lesson.id, NOW);
    expect(progress.status).toBe("completed");
    expect(progress.completedAt).toBe(NOW.toISOString());
  });

  it("restamps a lesson it already has a row for with the given time", () => {
    const mod = t.addModule("Basics", 1);
    const lesson = t.addLesson(mod.id, 1);
    t.page.markLessonComplete(student.userId, lesson.id, NOW);
    const later = new Date("2026-03-02T08:30:00.000Z");

    const progress = t.page.markLessonComplete(
      student.userId,
      lesson.id,
      later
    );
    expect(progress.completedAt).toBe(later.toISOString());
  });
});
