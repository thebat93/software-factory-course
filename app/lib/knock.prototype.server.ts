// PROTOTYPE — throwaway spike for "Does Knock hold up against Cadence?".
// Lives on the prototype/knock-spike branch only. Never merge.
import Knock, { signUserToken } from "@knocklabs/node";
import { and, desc, eq, isNull, ne } from "drizzle-orm";
import { db } from "~/db";
import { comments, courses, lessons, modules, users, UserRole } from "~/db/schema";

// Nothing loads .env into process.env today (see the vendor sign-up ticket).
if (!process.env.KNOCK_API_KEY) process.loadEnvFile(".env");

export const knock = new Knock({ apiKey: process.env.KNOCK_API_KEY });
export const FEED_CHANNEL_ID = process.env.KNOCK_FEED_CHANNEL_ID!;
export const PUBLIC_API_KEY = process.env.KNOCK_PUBLIC_API_KEY!;

export const WORKFLOW_DISCUSSION_REPLY = "discussion-reply";
export const WORKFLOW_NEW_ENROLLMENT = "new-enrollment";

/** Knock recipient id for a Cadence user. */
export const knockUserId = (userId: number) => String(userId);

export function getUser(userId: number) {
  return db.select().from(users).where(eq(users.id, userId)).get();
}

/** Identify (upsert) the Cadence user in Knock. */
export async function identify(userId: number) {
  const user = getUser(userId)!;
  return knock.users.update(knockUserId(userId), {
    name: user.name,
    email: user.email,
    avatar: user.avatarUrl ?? undefined,
  });
}

export function signToken(userId: number) {
  return signUserToken(knockUserId(userId), { expiresInSeconds: 3600 });
}

/**
 * Check 2: fire one real catalogue Notification — Discussion Reply →
 * question author. Uses the current user's latest Discussion Question and a
 * real reply to it when there is one; otherwise a staff member "replies".
 */
export async function triggerDiscussionReply(questionAuthorId: number) {
  const question = db
    .select({
      id: comments.id,
      body: comments.body,
      lessonId: comments.lessonId,
      lessonTitle: lessons.title,
      courseSlug: courses.slug,
      courseTitle: courses.title,
      instructorId: courses.instructorId,
    })
    .from(comments)
    .innerJoin(lessons, eq(lessons.id, comments.lessonId))
    .innerJoin(modules, eq(modules.id, lessons.moduleId))
    .innerJoin(courses, eq(courses.id, modules.courseId))
    .where(
      and(
        eq(comments.userId, questionAuthorId),
        isNull(comments.parentId),
        isNull(comments.deletedAt)
      )
    )
    .orderBy(desc(comments.createdAt))
    .get();
  if (!question) {
    throw new Error(
      "This user has no Discussion Question. Switch to a Student who asked one."
    );
  }
  const reply = db
    .select({ id: comments.id, body: comments.body, userId: comments.userId })
    .from(comments)
    .where(
      and(
        eq(comments.parentId, question.id),
        ne(comments.userId, questionAuthorId),
        isNull(comments.deletedAt)
      )
    )
    .orderBy(desc(comments.createdAt))
    .get();
  const replierId = reply?.userId ?? question.instructorId;
  const replier = getUser(replierId!)!;
  await identify(replier.id);
  return knock.workflows.trigger(WORKFLOW_DISCUSSION_REPLY, {
    recipients: [knockUserId(questionAuthorId)],
    actor: knockUserId(replier.id),
    data: {
      question_excerpt: question.body.slice(0, 140),
      reply_excerpt: (reply?.body ?? "(prototype reply)").slice(0, 140),
      lesson_title: question.lessonTitle,
      course_title: question.courseTitle,
      url: `/courses/${question.courseSlug}/lessons/${question.lessonId}#comment-${reply?.id ?? question.id}`,
    },
  });
}

/** Check 4: new Enrollment → Instructor. A random Student "enrolls". */
export async function triggerNewEnrollment(instructorId: number) {
  const course = db
    .select()
    .from(courses)
    .where(eq(courses.instructorId, instructorId))
    .get();
  if (!course) throw new Error("This user teaches no course. Switch to an Instructor.");
  const student = db
    .select()
    .from(users)
    .where(eq(users.role, UserRole.Student))
    .get()!;
  await identify(student.id);
  return knock.workflows.trigger(WORKFLOW_NEW_ENROLLMENT, {
    recipients: [knockUserId(instructorId)],
    actor: knockUserId(student.id),
    data: { course_title: course.title, url: `/instructor/${course.id}/students` },
  });
}

export function getPreferences(userId: number) {
  return knock.users.getPreferences(knockUserId(userId), "default");
}

/**
 * Check 4 option B: Cadence writes "off by default" itself. The user's
 * default preference set turns the category off on every channel.
 */
export function setEnrollmentOptIn(userId: number, optedIn: boolean) {
  return knock.users.setPreferences(knockUserId(userId), "default", {
    categories: {
      enrollments: { channel_types: { in_app_feed: optedIn, email: optedIn } },
    },
  });
}

/** Clear the user's preference set, so only environment defaults apply. */
export function clearPreferences(userId: number) {
  return knock.users.setPreferences(knockUserId(userId), "default", {
    categories: {},
    workflows: {},
    channel_types: {},
  });
}

// ---------------------------------------------------------------------------
// PROTOTYPE additions for "What does the Notification Feed look like in
// Cadence?" (branch prototype/notification-feed). Never merge.
// ---------------------------------------------------------------------------

export type FeedOp = "read" | "seen" | "unread" | "archive";

/**
 * Writes go through Cadence's server (decided in "Does Knock hold up against
 * Cadence?"): check that every message belongs to the session user, then use
 * the secret key.
 */
export async function markMessages(userId: number, op: FeedOp, ids: string[]) {
  const mine: string[] = [];
  for (const id of ids) {
    const m = await knock.messages.get(id);
    const r = m.recipient as unknown;
    const rid = typeof r === "string" ? r : (r as { id?: string } | undefined)?.id;
    if (rid === knockUserId(userId)) mine.push(id);
  }
  if (mine.length === 0) return { changed: 0 };
  const body = { message_ids: mine };
  // Knock's "read" does not imply "seen"; Cadence treats read as seen too.
  if (op === "read") {
    await knock.messages.batch.markAsSeen(body);
    await knock.messages.batch.markAsRead(body);
  }
  if (op === "seen") await knock.messages.batch.markAsSeen(body);
  if (op === "unread") await knock.messages.batch.markAsUnread(body);
  if (op === "archive") await knock.messages.batch.archive(body);
  return { changed: mine.length, rejected: ids.length - mine.length };
}

/** PROTOTYPE: seed N real Discussion Reply messages to test pagination. */
export async function seedReplies(userId: number, n: number) {
  const actors = db.select().from(users).all().filter((u) => u.id !== userId).slice(0, 6);
  for (const a of actors) await identify(a.id);
  const lessonsList = db
    .select({ id: lessons.id, title: lessons.title, slug: courses.slug, course: courses.title })
    .from(lessons)
    .innerJoin(modules, eq(modules.id, lessons.moduleId))
    .innerJoin(courses, eq(courses.id, modules.courseId))
    .limit(10)
    .all();
  let done = 0;
  const one = async (i: number) => {
    const a = actors[i % actors.length];
    const l = lessonsList[i % lessonsList.length];
    await knock.workflows.trigger(WORKFLOW_DISCUSSION_REPLY, {
      recipients: [knockUserId(userId)],
      actor: knockUserId(a.id),
      data: {
        question_excerpt: "(seeded question)",
        reply_excerpt: `Seeded reply #${i + 1} for the pagination test.`,
        lesson_title: l.title,
        course_title: l.course,
        url: `/courses/${l.slug}/lessons/${l.id}`,
      },
    });
    done++;
  };
  for (let i = 0; i < n; i += 10) {
    await Promise.all(Array.from({ length: Math.min(10, n - i) }, (_, j) => one(i + j)));
  }
  return { triggered: done };
}

/** PROTOTYPE: mark ALL of a user's feed messages, not only the loaded page. */
export function markAllForUser(userId: number, action: "seen" | "read") {
  return knock.channels.bulk.updateMessageStatus(FEED_CHANNEL_ID, action, {
    recipient_ids: [knockUserId(userId)],
    engagement_status: action === "seen" ? "unseen" : "unread",
  });
}
