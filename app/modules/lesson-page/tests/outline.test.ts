import { describe, it, expect, beforeEach } from "vitest";
import { setUp } from "./fixtures";

let t: ReturnType<typeof setUp>;

beforeEach(() => {
  t = setUp();
});

function twoModules() {
  const second = t.addModule("Second", 2);
  const first = t.addModule("First", 1);
  const b = t.addLesson(first.id, 2);
  const a = t.addLesson(first.id, 1);
  const c = t.addLesson(second.id, 1);
  return { first, second, a, b, c };
}

describe("getLessonOutline", () => {
  it("is null for a lesson that does not exist", () => {
    twoModules();
    expect(t.page.getLessonOutline(t.base.course.id, 9999)).toBeNull();
  });

  it("is null for a course that does not exist", () => {
    const { a } = twoModules();
    expect(t.page.getLessonOutline(9999, a.id)).toBeNull();
  });

  it("returns the course, its module and the curriculum in position order", () => {
    const { first, second, a, b, c } = twoModules();
    const outline = t.page.getLessonOutline(t.base.course.id, b.id);

    expect(outline?.course).toEqual({
      id: t.base.course.id,
      title: "Test Course",
      slug: "test-course",
    });
    expect(outline?.module).toEqual({ id: first.id, title: "First" });
    expect(outline?.lesson.id).toBe(b.id);
    expect(outline?.curriculum).toEqual([
      {
        id: first.id,
        title: "First",
        lessons: [
          { id: a.id, title: "Lesson 1" },
          { id: b.id, title: "Lesson 2" },
        ],
      },
      {
        id: second.id,
        title: "Second",
        lessons: [{ id: c.id, title: "Lesson 1" }],
      },
    ]);
  });

  it("leaves out another course's lessons", () => {
    const { a, b, c } = twoModules();
    t.addOtherCourse();
    const outline = t.page.getLessonOutline(t.base.course.id, a.id);
    expect(
      outline?.curriculum.flatMap((m) => m.lessons.map((l) => l.id))
    ).toEqual([a.id, b.id, c.id]);
  });

  it("links the previous and next lessons across modules", () => {
    const { first, second, a, b, c } = twoModules();
    const outline = t.page.getLessonOutline(t.base.course.id, b.id);

    expect(outline?.prevLesson).toEqual({
      id: a.id,
      title: "Lesson 1",
      moduleId: first.id,
      moduleTitle: "First",
    });
    expect(outline?.nextLesson).toEqual({
      id: c.id,
      title: "Lesson 1",
      moduleId: second.id,
      moduleTitle: "Second",
    });
  });

  it("has no previous lesson for the first and no next lesson for the last", () => {
    const { a, c } = twoModules();
    expect(
      t.page.getLessonOutline(t.base.course.id, a.id)?.prevLesson
    ).toBeNull();
    expect(
      t.page.getLessonOutline(t.base.course.id, c.id)?.nextLesson
    ).toBeNull();
  });
});

describe("getInstructorName", () => {
  it("names the instructor", () => {
    expect(t.page.getInstructorName(t.base.instructor.id)).toBe(
      "Test Instructor"
    );
  });

  it("falls back when the instructor is missing", () => {
    expect(t.page.getInstructorName(9999)).toBe("your instructor");
  });
});
