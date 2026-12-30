import { and, desc, eq, inArray } from "drizzle-orm";
import {
  quizzes,
  quizQuestions,
  quizOptions,
  quizAttempts,
  quizAnswers,
  QuestionType,
} from "~/db/schema";
import type { Db } from "./db";

export function getQuizByLessonId(db: Db, lessonId: number) {
  return db.select().from(quizzes).where(eq(quizzes.lessonId, lessonId)).get();
}

type QuizOption = typeof quizOptions.$inferSelect;

function optionsByQuestion(db: Db, questionIds: number[]) {
  const byQuestion = new Map<number, QuizOption[]>();
  if (questionIds.length === 0) return byQuestion;
  const rows = db
    .select()
    .from(quizOptions)
    .where(inArray(quizOptions.questionId, questionIds))
    .all();
  for (const row of rows) {
    const list = byQuestion.get(row.questionId) ?? [];
    list.push(row);
    byQuestion.set(row.questionId, list);
  }
  return byQuestion;
}

export function getQuizWithQuestions(db: Db, quizId: number) {
  const quiz = db.select().from(quizzes).where(eq(quizzes.id, quizId)).get();
  if (!quiz) return null;

  const questions = db
    .select()
    .from(quizQuestions)
    .where(eq(quizQuestions.quizId, quizId))
    .orderBy(quizQuestions.position)
    .all();

  const options = optionsByQuestion(
    db,
    questions.map((q) => q.id)
  );
  const questionsWithOptions = questions.map((question) => ({
    ...question,
    options: options.get(question.id) ?? [],
  }));

  return { ...quiz, questions: questionsWithOptions };
}

export function getBestAttempt(db: Db, userId: number, quizId: number) {
  return db
    .select()
    .from(quizAttempts)
    .where(
      and(eq(quizAttempts.userId, userId), eq(quizAttempts.quizId, quizId))
    )
    .orderBy(desc(quizAttempts.score))
    .limit(1)
    .get();
}

function calculateGrade(score: number): string {
  if (score >= 0.9) return "A";
  if (score >= 0.8) return "B";
  if (score >= 0.7) return "C";
  if (score >= 0.6) return "D";
  return "F";
}

export type QuestionResult = {
  questionId: number;
  correct: boolean;
  selectedOptionId: number | null;
  correctOptionId: number | null;
};

type Question = typeof quizQuestions.$inferSelect;
type AttemptRef = { userId: number; quizId: number };

function correctOptionFor(q: Question, options: QuizOption[]) {
  if (
    q.questionType !== QuestionType.MultipleChoice &&
    q.questionType !== QuestionType.TrueFalse
  ) {
    return null;
  }
  return options.find((o) => o.isCorrect === true)?.id ?? null;
}

function gradeQuestions(
  db: Db,
  questions: Question[],
  selectedAnswers: Record<number, number>
): QuestionResult[] {
  const options = optionsByQuestion(
    db,
    questions.filter((q) => selectedAnswers[q.id]).map((q) => q.id)
  );
  return questions.map((q) => {
    const selected = selectedAnswers[q.id];
    if (!selected) {
      return {
        questionId: q.id,
        correct: false,
        selectedOptionId: null,
        correctOptionId: null,
      };
    }
    const correctOptionId = correctOptionFor(q, options.get(q.id) ?? []);
    return {
      questionId: q.id,
      correct: selected === correctOptionId,
      selectedOptionId: selected,
      correctOptionId,
    };
  });
}

// The attempt and its answers land together, or not at all: an attempt with
// no answers would show as a scored attempt nobody can review.
function saveAttempt(
  db: Db,
  { userId, quizId }: AttemptRef,
  graded: { score: number; passed: boolean; questionResults: QuestionResult[] }
) {
  return db.transaction((tx) => {
    const attempt = tx
      .insert(quizAttempts)
      .values({ userId, quizId, score: graded.score, passed: graded.passed })
      .returning()
      .get();

    const answers = graded.questionResults.flatMap((result) =>
      result.selectedOptionId === null
        ? []
        : [
            {
              attemptId: attempt.id,
              questionId: result.questionId,
              selectedOptionId: result.selectedOptionId,
            },
          ]
    );
    if (answers.length > 0) tx.insert(quizAnswers).values(answers).run();
    return attempt;
  });
}

export function computeResult(
  db: Db,
  { userId, quizId }: AttemptRef,
  selectedAnswers: Record<number, number>
) {
  try {
    const quiz = db.select().from(quizzes).where(eq(quizzes.id, quizId)).get();
    if (!quiz) {
      console.error("quiz not found");
      return null;
    }

    const questions = db
      .select()
      .from(quizQuestions)
      .where(eq(quizQuestions.quizId, quizId))
      .orderBy(quizQuestions.position)
      .all();

    const questionResults = gradeQuestions(db, questions, selectedAnswers);
    const correct = questionResults.filter((r) => r.correct).length;
    const total = questions.length;
    const scoreValue = total > 0 ? correct / total : 0;
    const passed = scoreValue > 0.7;
    const grade = calculateGrade(scoreValue);

    const attempt = saveAttempt(
      db,
      { userId, quizId },
      { score: scoreValue, passed, questionResults }
    );

    return {
      attemptId: attempt.id,
      score: scoreValue,
      passed,
      grade,
      totalCorrect: correct,
      totalQuestions: total,
      questionResults,
    };
  } catch (error) {
    console.error(error);
    return null;
  }
}
