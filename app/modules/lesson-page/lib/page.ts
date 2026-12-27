import { quizzes } from "~/db/schema";
import { eq } from "drizzle-orm";
import type { Db } from "./db";
import {
  flattenCourseLessons,
  getCourseWithDetails,
  getLessonById,
  getModuleById,
  getUserById,
} from "./course";
import {
  calculateWatchProgress,
  getLastWatchPosition,
  getLessonProgress,
  getLessonProgressForCourse,
  markLessonInProgress,
} from "./progress";
import {
  getBestAttempt,
  getQuizByLessonId,
  getQuizWithQuestions,
} from "./quiz";
import { getCommentById, getLessonThread, renderThread } from "./thread";

/** The lesson with its module and the course outline, or null if any is missing. */
export function getLessonOutline(db: Db, courseId: number, lessonId: number) {
  const course = getCourseWithDetails(db, courseId);
  const lesson = getLessonById(db, lessonId);
  const mod = lesson ? getModuleById(db, lesson.moduleId) : undefined;
  if (!course || !lesson || !mod) return null;

  const curriculum = course.modules.map((m) => ({
    id: m.id,
    title: m.title,
    lessons: m.lessons.map((l) => ({
      id: l.id,
      title: l.title,
    })),
  }));

  const allLessons = flattenCourseLessons(course);
  const currentIndex = allLessons.findIndex((l) => l.id === lessonId);
  const prevLesson = currentIndex > 0 ? allLessons[currentIndex - 1] : null;
  const nextLesson =
    currentIndex < allLessons.length - 1 ? allLessons[currentIndex + 1] : null;

  return {
    course: { id: course.id, title: course.title, slug: course.slug },
    curriculum,
    module: { id: mod.id, title: mod.title },
    lesson,
    prevLesson,
    nextLesson,
  };
}

/**
 * Marks the lesson in progress for the Student and returns their progress
 * through it and through the course.
 */
export function recordLessonView(
  db: Db,
  { userId, courseId }: { userId: number; courseId: number },
  lesson: {
    id: number;
    videoUrl: string | null;
    durationMinutes: number | null;
  }
) {
  let lastWatchPosition = 0;
  let watchProgress = 0;
  const lessonProgressMap: Record<number, string> = {};

  markLessonInProgress(db, userId, lesson.id);
  const progress = getLessonProgress(db, userId, lesson.id);
  const lessonStatus: string | null = progress?.status ?? null;

  for (const record of getLessonProgressForCourse(db, userId, courseId)) {
    lessonProgressMap[record.lessonId] = record.status;
  }

  if (lesson.videoUrl) {
    lastWatchPosition = getLastWatchPosition(db, userId, lesson.id);
    const videoDurationSeconds = (lesson.durationMinutes ?? 0) * 60;
    if (videoDurationSeconds > 0) {
      watchProgress = calculateWatchProgress(
        db,
        { userId, lessonId: lesson.id },
        videoDurationSeconds
      );
    }
  }

  return { lessonStatus, lastWatchPosition, watchProgress, lessonProgressMap };
}

export type LessonQuiz = {
  id: number;
  title: string;
  passingScore: number;
  questions: Array<{
    id: number;
    questionText: string;
    questionType: string;
    position: number;
    options: Array<{ id: number; optionText: string }>;
  }>;
};

/** The lesson's quiz without its answers, and the person's best attempt at it. */
export function getLessonQuiz(db: Db, lessonId: number, userId: number | null) {
  const quizRecord = getQuizByLessonId(db, lessonId);
  let quiz: LessonQuiz | null = null;
  let bestAttempt: { score: number; passed: boolean } | null = null;

  if (quizRecord) {
    const quizData = getQuizWithQuestions(db, quizRecord.id);
    if (quizData) {
      // Strip isCorrect from options so answers aren't leaked to the client
      quiz = {
        id: quizData.id,
        title: quizData.title,
        passingScore: quizData.passingScore,
        questions: quizData.questions.map((q) => ({
          id: q.id,
          questionText: q.questionText,
          questionType: q.questionType,
          position: q.position,
          options: q.options.map((o) => ({
            id: o.id,
            optionText: o.optionText,
          })),
        })),
      };
    }

    if (userId) {
      const best = getBestAttempt(db, userId, quizRecord.id);
      if (best) {
        bestAttempt = { score: best.score, passed: best.passed };
      }
    }
  }

  return { quiz, bestAttempt };
}

export async function getRenderedThread(db: Db, lessonId: number) {
  return renderThread(getLessonThread(db, lessonId));
}

export function getInstructorName(db: Db, instructorId: number) {
  return getUserById(db, instructorId)?.name ?? "your instructor";
}

/**
 * The comment, only if it belongs to this lesson, so a comment elsewhere can't
 * be reached by posting its id to this lesson's route.
 */
export function findLessonComment(db: Db, commentId: number, lessonId: number) {
  const comment = getCommentById(db, commentId);
  return comment && comment.lessonId === lessonId ? comment : undefined;
}

/** The quiz, only if it belongs to this lesson. */
export function findLessonQuiz(db: Db, quizId: number, lessonId: number) {
  const quiz = db.select().from(quizzes).where(eq(quizzes.id, quizId)).get();
  return quiz && quiz.lessonId === lessonId ? quiz : undefined;
}
