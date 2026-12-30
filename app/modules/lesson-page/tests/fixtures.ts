import { createTestDb, seedBaseData, type TestDb } from "~/test/setup";
import * as schema from "~/db/schema";
import { markdown } from "~/lib/text";
import { createLessonPage } from "../index.server";

export function setUp() {
  const db = createTestDb();
  const base = seedBaseData(db);
  const page = createLessonPage(db);
  return { db, base, page, ...builders(db, base) };
}

function builders(db: TestDb, base: ReturnType<typeof seedBaseData>) {
  const courseId = base.course.id;
  function addModule(title: string, position: number) {
    return db
      .insert(schema.modules)
      .values({ courseId, title, position })
      .returning()
      .get();
  }

  function addLesson(
    moduleId: number,
    position: number,
    extra: Partial<typeof schema.lessons.$inferInsert> = {}
  ) {
    return db
      .insert(schema.lessons)
      .values({ moduleId, title: `Lesson ${position}`, position, ...extra })
      .returning()
      .get();
  }

  function watch(userId: number, lessonId: number, positionSeconds: number) {
    db.insert(schema.videoWatchEvents)
      .values({ userId, lessonId, eventType: "progress", positionSeconds })
      .run();
  }

  const addOtherCourse = () => addLessonInOtherCourse(db, base);

  return { addModule, addLesson, watch, addOtherCourse };
}

function addLessonInOtherCourse(
  db: TestDb,
  base: ReturnType<typeof seedBaseData>
) {
  const course = db
    .insert(schema.courses)
    .values({
      title: "Other Course",
      slug: "other-course",
      description: "Another course",
      salesCopy: markdown("Another course"),
      instructorId: base.instructor.id,
      categoryId: base.category.id,
      status: schema.CourseStatus.Published,
    })
    .returning()
    .get();
  const mod = db
    .insert(schema.modules)
    .values({ courseId: course.id, title: "Elsewhere", position: 1 })
    .returning()
    .get();
  return db
    .insert(schema.lessons)
    .values({ moduleId: mod.id, title: "Elsewhere 1", position: 1 })
    .returning()
    .get();
}
