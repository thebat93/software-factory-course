import { describe, it, expect, beforeEach } from "vitest";
import { createTestDb, type TestDb } from "~/test/setup";
import * as schema from "~/db/schema";
import { CourseStatus, UserRole } from "~/db/schema";
import { markdown } from "~/lib/text";
import { createLandingPage } from "../index.server";

let db: TestDb;
let instructorId: number;
let categoryId: number;

// ─── Fixtures ───
// The module only reads, so rows go in directly. Kept in one place so a
// schema change touches only this block.

let counter = 0;

function addUser(name: string, role = UserRole.Student) {
  counter += 1;
  return db
    .insert(schema.users)
    .values({ name, email: `user${counter}@example.com`, role })
    .returning()
    .get();
}

function addCategory(name: string) {
  return db
    .insert(schema.categories)
    .values({ name, slug: name.toLowerCase() })
    .returning()
    .get();
}

function addCourse(
  title: string,
  {
    status = CourseStatus.Published,
    createdAt = "2026-01-01T00:00:00.000Z",
    instructor = instructorId,
  } = {}
) {
  counter += 1;
  return db
    .insert(schema.courses)
    .values({
      title,
      slug: `course-${counter}`,
      description: `About ${title}`,
      salesCopy: markdown(`## ${title}`),
      instructorId: instructor,
      categoryId,
      status,
      createdAt,
    })
    .returning()
    .get();
}

function addLessons(courseId: number, perModule: number[]) {
  perModule.forEach((count, position) => {
    const mod = db
      .insert(schema.modules)
      .values({ courseId, title: `Module ${position}`, position })
      .returning()
      .get();
    for (let i = 0; i < count; i++) {
      db.insert(schema.lessons)
        .values({ moduleId: mod.id, title: `Lesson ${i}`, position: i })
        .run();
    }
  });
}

function enroll(userId: number, courseId: number) {
  db.insert(schema.enrollments).values({ userId, courseId }).run();
}

beforeEach(() => {
  db = createTestDb();
  instructorId = addUser("Ida Instructor", UserRole.Instructor).id;
  categoryId = addCategory("Programming").id;
});

const get = () => createLandingPage(db).get();

describe("featured courses", () => {
  it("are the three newest published courses, newest first", () => {
    addCourse("Oldest", { createdAt: "2026-01-01T00:00:00.000Z" });
    addCourse("Newest", { createdAt: "2026-04-01T00:00:00.000Z" });
    addCourse("Second", { createdAt: "2026-03-01T00:00:00.000Z" });
    addCourse("Third", { createdAt: "2026-02-01T00:00:00.000Z" });

    expect(get().featuredCourses.map((c) => c.title)).toEqual([
      "Newest",
      "Second",
      "Third",
    ]);
  });

  it("put the later-added course first when two share a creation time", () => {
    addCourse("Added first");
    addCourse("Added second");

    expect(get().featuredCourses.map((c) => c.title)).toEqual([
      "Added second",
      "Added first",
    ]);
  });

  it("leave out drafts and archived courses", () => {
    addCourse("Draft", {
      status: CourseStatus.Draft,
      createdAt: "2026-05-01T00:00:00.000Z",
    });
    addCourse("Archived", {
      status: CourseStatus.Archived,
      createdAt: "2026-05-01T00:00:00.000Z",
    });
    addCourse("Live");

    expect(get().featuredCourses.map((c) => c.title)).toEqual(["Live"]);
  });

  it("carry the instructor, category and lesson count across all modules", () => {
    const course = addCourse("Counted");
    addLessons(course.id, [2, 3]);
    const other = addCourse("Other", { createdAt: "2025-01-01T00:00:00.000Z" });
    addLessons(other.id, [4]);

    expect(get().featuredCourses[0]).toEqual({
      id: course.id,
      title: "Counted",
      slug: course.slug,
      description: "About Counted",
      coverImageUrl: null,
      instructorName: "Ida Instructor",
      categoryName: "Programming",
      lessonCount: 5,
    });
    expect(get().featuredCourses[1].lessonCount).toBe(4);
  });

  it("count zero lessons for a course with no modules", () => {
    addCourse("Empty");

    expect(get().featuredCourses[0].lessonCount).toBe(0);
  });

  it("are empty when nothing is published", () => {
    expect(get().featuredCourses).toEqual([]);
  });
});

describe("stats", () => {
  it("are all zero on an empty catalogue, apart from categories", () => {
    expect(get().stats).toEqual({
      courses: 0,
      categories: 1,
      instructors: 0,
      students: 0,
    });
  });

  it("count every published course, not just the featured ones", () => {
    for (let i = 0; i < 5; i++) addCourse(`Course ${i}`);
    addCourse("Draft", { status: CourseStatus.Draft });

    expect(get().stats.courses).toBe(5);
  });

  it("count categories", () => {
    addCategory("Design");

    expect(get().stats.categories).toBe(2);
  });

  it("count instructors with a published course, once each", () => {
    const second = addUser("Sam Second", UserRole.Instructor).id;
    const draftOnly = addUser("Dee Draft", UserRole.Instructor).id;
    addCourse("A");
    addCourse("B");
    addCourse("C", { instructor: second });
    addCourse("D", { instructor: draftOnly, status: CourseStatus.Draft });

    expect(get().stats.instructors).toBe(2);
  });

  it("count each enrolled student once, ignoring enrollments in unpublished courses", () => {
    const a = addCourse("A");
    const b = addCourse("B");
    const draft = addCourse("Draft", { status: CourseStatus.Draft });
    const twice = addUser("Twice").id;
    const once = addUser("Once").id;
    const draftOnly = addUser("Draft Only").id;
    addUser("Never");
    enroll(twice, a.id);
    enroll(twice, b.id);
    enroll(once, b.id);
    enroll(draftOnly, draft.id);

    expect(get().stats.students).toBe(2);
  });
});
