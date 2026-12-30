import { db } from "~/db";
import type { Db } from "./lib/db";
import {
  findLessonComment,
  findLessonQuiz,
  getInstructorName,
  getLessonOutline,
  getLessonQuiz,
  getRenderedThread,
  recordLessonView,
} from "./lib/page";
import { markLessonComplete } from "./lib/progress";
import { computeResult } from "./lib/quiz";

export type { LessonQuiz } from "./lib/page";
export type { RenderedComment } from "./lib/thread";
export type { QuestionResult } from "./lib/quiz";

/** A graded, saved quiz attempt, as the submit-quiz action returns it. */
export type QuizResult = NonNullable<ReturnType<typeof computeResult>>;

/**
 * Everything the Lesson page reads and writes: the outline, the Student's
 * progress, the Discussion and the quiz. Bookmarks, Notes and comment writes
 * live in their own `~/lib` services.
 */
export function createLessonPage(db: Db) {
  return {
    getLessonOutline: (courseId: number, lessonId: number) =>
      getLessonOutline(db, courseId, lessonId),
    recordLessonView: (
      student: { userId: number; courseId: number },
      lesson: Parameters<typeof recordLessonView>[2]
    ) => recordLessonView(db, student, lesson),
    getLessonQuiz: (lessonId: number, userId: number | null) =>
      getLessonQuiz(db, lessonId, userId),
    getRenderedThread: (lessonId: number) => getRenderedThread(db, lessonId),
    getInstructorName: (instructorId: number) =>
      getInstructorName(db, instructorId),
    findLessonComment: (commentId: number, lessonId: number) =>
      findLessonComment(db, commentId, lessonId),
    findLessonQuiz: (quizId: number, lessonId: number) =>
      findLessonQuiz(db, quizId, lessonId),
    markLessonComplete: (userId: number, lessonId: number, now: Date) =>
      markLessonComplete(db, { userId, lessonId }, now),
    scoreQuiz: (
      attempt: { userId: number; quizId: number },
      selectedAnswers: Record<number, number>
    ) => computeResult(db, attempt, selectedAnswers),
  };
}

export const lessonPage = createLessonPage(db);
