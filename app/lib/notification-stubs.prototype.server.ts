// PROTOTYPE — stub Notifications for catalogue entries that have no Knock
// workflow yet. Only discussion-reply and new-enrollment are real Knock
// workflows today. Branch prototype/notification-feed only. Never merge.
import { eq } from "drizzle-orm";
import { db } from "~/db";
import { courses, users, UserRole } from "~/db/schema";

export type StubItem = {
  id: string;
  type: string;
  actor: { name: string; avatarUrl: string | null } | null;
  data: Record<string, string>;
  insertedAt: string;
  readAt: string | null;
  seenAt: string | null;
};

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

export function stubItemsFor(userId: number, role: UserRole, isTeamAdmin: boolean): StubItem[] {
  const allCourses = db.select().from(courses).all();
  const others = db.select().from(users).all().filter((u) => u.id !== userId);
  const course = (i: number) => allCourses[i % allCourses.length];
  const person = (i: number) => {
    const u = others[i % others.length];
    return { name: u.name, avatarUrl: u.avatarUrl ?? null };
  };
  const items: StubItem[] = [];

  if (role === UserRole.Student) {
    items.push(
      {
        id: "stub-refund-approved",
        type: "refund-approved",
        actor: null,
        data: { course_title: course(0).title, note: "Sorry the course wasn't a fit. The refund goes back to your card in 5–10 days.", url: `/courses/${course(0).slug}` },
        insertedAt: ago(90), readAt: null, seenAt: null,
      },
      {
        id: "stub-refund-declined",
        type: "refund-declined",
        actor: null,
        data: { course_title: course(1).title, note: "You completed 80% of the course, which is past our refund window.", url: `/courses/${course(1).slug}` },
        insertedAt: ago(60 * 30), readAt: ago(60 * 29), seenAt: ago(60 * 29),
      }
    );
  }
  if (role === UserRole.Instructor) {
    const mine = db.select().from(courses).where(eq(courses.instructorId, userId)).all();
    const c = mine[0] ?? course(0);
    items.push(
      {
        id: "stub-discussion-question",
        type: "discussion-question",
        actor: person(2),
        data: { course_title: c.title, lesson_title: "Lesson 3: Getting started", excerpt: "Why does the example use a Map instead of a plain object here? Is there a performance reason?", url: `/instructor/questions` },
        insertedAt: ago(12), readAt: null, seenAt: null,
      },
      {
        id: "stub-discussion-question-2",
        type: "discussion-question",
        actor: person(5),
        data: { course_title: c.title, lesson_title: "Lesson 7: Wrap-up", excerpt: "The link to the exercise files is broken.", url: `/instructor/questions` },
        insertedAt: ago(60 * 26), readAt: ago(60 * 20), seenAt: ago(60 * 20),
      }
    );
  }
  if (role === UserRole.Admin) {
    items.push(
      {
        id: "stub-refund-requested",
        type: "refund-requested",
        actor: person(1),
        data: { course_title: course(2).title, amount: "$49.00", excerpt: "I bought the wrong course by mistake.", url: "/admin/refunds" },
        insertedAt: ago(5), readAt: null, seenAt: null,
      },
      {
        id: "stub-refund-requested-2",
        type: "refund-requested",
        actor: person(4),
        data: { course_title: course(3).title, amount: "$129.00", excerpt: "The course content is out of date.", url: "/admin/refunds" },
        insertedAt: ago(60 * 50), readAt: ago(60 * 49), seenAt: ago(60 * 49),
      }
    );
  }
  if (isTeamAdmin) {
    items.push({
      id: "stub-seat-claimed",
      type: "seat-claimed",
      actor: person(3),
      data: { course_title: course(0).title, seats_left: "3 of 10", url: "/team" },
      insertedAt: ago(40), readAt: null, seenAt: null,
    });
  }
  return items;
}
