import type { LessonQuiz } from "~/modules/lesson-page/index.server";

export type {
  LessonQuiz as Quiz,
  QuestionResult,
  QuizResult,
} from "~/modules/lesson-page/index.server";

export type QuizQuestion = LessonQuiz["questions"][number];
