import { describe, it, expect, beforeEach } from "vitest";
import * as schema from "~/db/schema";
import { QuestionType } from "~/db/schema";
import { setUp } from "./fixtures";

let t: ReturnType<typeof setUp>;
let lessonId: number;

beforeEach(() => {
  t = setUp();
  lessonId = t.addLesson(t.addModule("Basics", 1).id, 1).id;
});

function addQuiz(onLesson = lessonId) {
  return t.db
    .insert(schema.quizzes)
    .values({ lessonId: onLesson, title: "Check-in", passingScore: 0.7 })
    .returning()
    .get();
}

function addQuestion(
  quizId: number,
  position: number,
  questionType = QuestionType.MultipleChoice
) {
  const question = t.db
    .insert(schema.quizQuestions)
    .values({ quizId, questionText: `Q${position}`, questionType, position })
    .returning()
    .get();
  const [wrong, right] = ["Wrong", "Right"].map((optionText) =>
    t.db
      .insert(schema.quizOptions)
      .values({
        questionId: question.id,
        optionText,
        isCorrect: optionText === "Right",
      })
      .returning()
      .get()
  );
  return { question, right, wrong };
}

function quizWith(count: number) {
  const quiz = addQuiz();
  const questions = Array.from({ length: count }, (_, i) =>
    addQuestion(
      quiz.id,
      i + 1,
      i % 2 === 0 ? QuestionType.MultipleChoice : QuestionType.TrueFalse
    )
  );
  return { quiz, questions };
}

const student = () => t.base.user.id;

describe("getLessonQuiz", () => {
  it("is empty for a lesson without a quiz", () => {
    expect(t.page.getLessonQuiz(lessonId, student())).toEqual({
      quiz: null,
      bestAttempt: null,
    });
  });

  it("returns the questions in order without saying which option is right", () => {
    const quiz = addQuiz();
    const second = addQuestion(quiz.id, 2);
    const first = addQuestion(quiz.id, 1, QuestionType.TrueFalse);

    expect(t.page.getLessonQuiz(lessonId, null).quiz).toEqual({
      id: quiz.id,
      title: "Check-in",
      passingScore: 0.7,
      questions: [first, second].map(({ question, right, wrong }) => ({
        id: question.id,
        questionText: question.questionText,
        questionType: question.questionType,
        position: question.position,
        options: [
          { id: wrong.id, optionText: "Wrong" },
          { id: right.id, optionText: "Right" },
        ],
      })),
    });
  });

  it("returns the person's best attempt", () => {
    const { quiz, questions } = quizWith(2);
    const answers = (picks: number[]) =>
      Object.fromEntries(questions.map((q, i) => [q.question.id, picks[i]]));
    t.page.scoreQuiz(
      { userId: student(), quizId: quiz.id },
      answers([questions[0].right.id, questions[1].wrong.id])
    );
    t.page.scoreQuiz(
      { userId: student(), quizId: quiz.id },
      answers([questions[0].right.id, questions[1].right.id])
    );

    expect(t.page.getLessonQuiz(lessonId, student()).bestAttempt).toEqual({
      score: 1,
      passed: true,
    });
    expect(t.page.getLessonQuiz(lessonId, null).bestAttempt).toBeNull();
    expect(
      t.page.getLessonQuiz(lessonId, t.base.instructor.id).bestAttempt
    ).toBeNull();
  });
});

describe("scoreQuiz", () => {
  it("grades each question and saves the attempt", () => {
    const { quiz, questions } = quizWith(2);
    const [mc, tf] = questions;

    const result = t.page.scoreQuiz(
      { userId: student(), quizId: quiz.id },
      { [mc.question.id]: mc.right.id, [tf.question.id]: tf.wrong.id }
    );

    expect(result).toEqual({
      attemptId: expect.any(Number),
      score: 0.5,
      passed: false,
      grade: "F",
      totalCorrect: 1,
      totalQuestions: 2,
      questionResults: [
        {
          questionId: mc.question.id,
          correct: true,
          selectedOptionId: mc.right.id,
          correctOptionId: mc.right.id,
        },
        {
          questionId: tf.question.id,
          correct: false,
          selectedOptionId: tf.wrong.id,
          correctOptionId: tf.right.id,
        },
      ],
    });
    const saved = t.db.select().from(schema.quizAnswers).all();
    expect(saved.map((a) => a.selectedOptionId)).toEqual([
      mc.right.id,
      tf.wrong.id,
    ]);
    expect(saved.every((a) => a.attemptId === result?.attemptId)).toBe(true);
  });

  it("marks an unanswered question wrong and saves no answer for it", () => {
    const { quiz, questions } = quizWith(2);

    const result = t.page.scoreQuiz(
      { userId: student(), quizId: quiz.id },
      { [questions[0].question.id]: questions[0].right.id }
    );

    expect(result?.questionResults[1]).toEqual({
      questionId: questions[1].question.id,
      correct: false,
      selectedOptionId: null,
      correctOptionId: null,
    });
    expect(t.db.select().from(schema.quizAnswers).all()).toHaveLength(1);
  });

  // Pins the existing rule: a pass needs more than 70%, whatever the quiz's
  // passingScore says.
  it.each([
    { right: 10, grade: "A", passed: true },
    { right: 9, grade: "A", passed: true },
    { right: 8, grade: "B", passed: true },
    { right: 7, grade: "C", passed: false },
    { right: 6, grade: "D", passed: false },
    { right: 5, grade: "F", passed: false },
  ])(
    "scores $right of 10 as $grade, passed: $passed",
    ({ right, grade, passed }) => {
      const total = 10;
      const { quiz, questions } = quizWith(total);
      const answers = Object.fromEntries(
        questions.map((q, i) => [
          q.question.id,
          i < right ? q.right.id : q.wrong.id,
        ])
      );

      const result = t.page.scoreQuiz(
        { userId: student(), quizId: quiz.id },
        answers
      );
      expect(result).toMatchObject({ score: right / total, grade, passed });
    }
  );

  it("scores a quiz with no questions as zero", () => {
    const quiz = addQuiz();
    expect(
      t.page.scoreQuiz({ userId: student(), quizId: quiz.id }, {})
    ).toMatchObject({ score: 0, passed: false, totalQuestions: 0 });
  });

  it("returns null for a quiz that does not exist", () => {
    expect(
      t.page.scoreQuiz({ userId: student(), quizId: 9999 }, {})
    ).toBeNull();
  });
});

describe("findLessonQuiz", () => {
  it("finds the quiz on this lesson", () => {
    const quiz = addQuiz();
    expect(t.page.findLessonQuiz(quiz.id, lessonId)?.id).toBe(quiz.id);
  });

  it("does not find a quiz on another lesson", () => {
    const otherLesson = t.addLesson(t.addModule("Other", 2).id, 1).id;
    const quiz = addQuiz(otherLesson);
    expect(t.page.findLessonQuiz(quiz.id, lessonId)).toBeUndefined();
    expect(t.page.findLessonQuiz(9999, lessonId)).toBeUndefined();
  });
});

describe("a question without a correct option", () => {
  function addBareQuestion(quizId: number, optionTexts: string[]) {
    const question = t.db
      .insert(schema.quizQuestions)
      .values({
        quizId,
        questionText: "Unfinished",
        questionType: QuestionType.MultipleChoice,
        position: 1,
      })
      .returning()
      .get();
    const options = optionTexts.map((optionText) =>
      t.db
        .insert(schema.quizOptions)
        .values({ questionId: question.id, optionText, isCorrect: false })
        .returning()
        .get()
    );
    return { question, options };
  }

  it("shows a question with no options as having none", () => {
    const quiz = addQuiz();
    addBareQuestion(quiz.id, []);

    expect(
      t.page.getLessonQuiz(lessonId, null).quiz?.questions[0].options
    ).toEqual([]);
  });

  it("grades an answer to a question with no options as wrong", () => {
    const quiz = addQuiz();
    const { question } = addBareQuestion(quiz.id, []);
    const elsewhere = addQuestion(addQuiz().id, 1);

    const result = t.page.scoreQuiz(
      { userId: student(), quizId: quiz.id },
      { [question.id]: elsewhere.right.id }
    );

    expect(result?.questionResults[0]).toEqual({
      questionId: question.id,
      correct: false,
      selectedOptionId: elsewhere.right.id,
      correctOptionId: null,
    });
  });

  it("grades an answer to a question with no option marked right as wrong", () => {
    const quiz = addQuiz();
    const { question, options } = addBareQuestion(quiz.id, ["A", "B"]);

    const result = t.page.scoreQuiz(
      { userId: student(), quizId: quiz.id },
      { [question.id]: options[0].id }
    );

    expect(result?.questionResults[0]).toMatchObject({
      correct: false,
      correctOptionId: null,
    });
  });
});

describe("saving an attempt", () => {
  it("saves neither the attempt nor any answer when one answer fails to save", () => {
    const { quiz, questions } = quizWith(2);

    const result = t.page.scoreQuiz(
      { userId: student(), quizId: quiz.id },
      {
        [questions[0].question.id]: questions[0].right.id,
        [questions[1].question.id]: 999_999,
      }
    );

    expect(result).toBeNull();
    expect(t.db.select().from(schema.quizAttempts).all()).toEqual([]);
    expect(t.db.select().from(schema.quizAnswers).all()).toEqual([]);
  });
});
