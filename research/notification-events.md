# Which events in Cadence could trigger a notification?

Research for [#3](https://github.com/thebat93/software-factory-course/issues/3), part of the map [#1](https://github.com/thebat93/software-factory-course/issues/1).

This file lists candidate events only. It does not choose the events for v1 of the notification feed.

## Method and sources

- Primary source: the code at commit `6fa73aa` (`origin/main`).
- I found every write to the database with `grep -rnE "\.(insert|update|delete)\(" app`. Then I read each action and service function that does the write.
- Cadence has no service layer. All writes are in route modules under `app/routes/`. Each line reference below is `file:line` at `6fa73aa`.
- Terms come from `GLOSSARY.md`. Note: `GLOSSARY.md` is not on `origin/main` yet. I read it from the main checkout, where it is an untracked file.
- Column names come from `app/db/schema.ts`.

## How to read the tables

- **Where**: the function that does the write, then the action line that calls it.
- **Actor**: the person who causes the event.
- **Could care**: the roles that could want a notification.
- **Data**: the values that the code has in scope at that point, with no extra query.
- **Actor ≠ recipient?**: "Yes" means that the notification goes to a person who did not cause the event. These events are the strongest candidates for a feed, because the recipient does not already see the result on screen.

## A. Events that the code has now

### A1. Purchases, Enrollments and Seats

| # | Event | Where | Actor | Could care | Data in scope | Actor ≠ recipient? |
|---|---|---|---|---|---|---|
| 1 | Individual Purchase made | `createPurchase` `app/routes/courses.$slug.purchase.tsx:180`, called at `:370` | Student | Student (receipt), Instructor (new sale), Platform Admin | `userId`, `course` (id, title, slug, price, `instructorId`), `pppPrice` (amount paid, cents), `country` | Instructor: yes. Student: no |
| 2 | Enrollment created from an Individual Purchase | `enrollUser` `courses.$slug.purchase.tsx:145` (insert `:167`), called at `:371` | Student | Student (welcome), Instructor (new Student) | `enrollment` row (id, `userId`, `courseId`, `enrolledAt`), `course` | Instructor: yes. Student: no |
| 3 | Team Licence purchased (Seats created) | `createTeamPurchase` `courses.$slug.purchase.tsx:245`, called at `:378`; Seats from `generateCoupons` `:222` | Team Admin | Team Admin (receipt, list of Seat codes), Instructor (new sale), Platform Admin | `purchase` (id, `amountPaid` = price × quantity, `country`), `team.id`, `quantity`, the Seat rows with `code` | Instructor: yes. Team Admin: no |
| 4 | A Student becomes a Team Admin (team created) | `getOrCreateTeamForUser` `courses.$slug.purchase.tsx:210` | Team Admin | Team Admin | `team.id`, `userId` | No. Part of event 3 |
| 5 | Seat claimed (Enrollment created from a Claimed Seat) | `redeemCoupon` `app/routes/redeem.$code.tsx:41` (Seat update `:84`, Enrollment insert `:92`), called at `:179` | Student who claims | **Team Admin** (who used my Seat), Instructor (new Student), Student (welcome) | `coupon` (id, `code`, `teamId`, `courseId`, `purchaseId`), `userId`, `redeemedAt`, `enrollment`, `purchase.userId` (the buyer, so the Team Admin) | Team Admin: yes. Instructor: yes |

### A2. Refund Requests

| # | Event | Where | Actor | Could care | Data in scope | Actor ≠ recipient? |
|---|---|---|---|---|---|---|
| 6 | Refund Request opened | `action` `app/routes/courses.$slug.refund.ts:114`, insert at `:215` | Buyer (Student, or Team Admin for a Team Licence) | **Platform Admin** (must decide it), buyer (confirmation), Instructor (possible lost sale) | `purchase` (id, `amountPaid`, `country`, `createdAt`), `reason`, `course` (id, title, `instructorId`), `learner` (name, email), `refundableAmount`, `watchedSeconds` | Platform Admin: yes. Instructor: yes. Buyer: no |

The route already builds a confirmation message for the buyer (`buildReversalEmail`, `courses.$slug.refund.ts:92`) and writes it to the server log at `:232`. There is no mail transport (comment at `:88-90`). The message uses "Reversal", a term that `GLOSSARY.md` tells us to avoid.

### A3. Questions and comments on lessons

| # | Event | Where | Actor | Could care | Data in scope | Actor ≠ recipient? |
|---|---|---|---|---|---|---|
| 7 | Question posted (top-level comment) | `createComment` `app/routes/courses.$slug.lessons.$lessonId.tsx:404` (insert `:430`), called at `:903` with `parentId` null | Student | **Instructor** (new question on my course), Platform Admin | `userId`, `lessonId`, `body`, `course` from `getCourseForLesson` (includes `instructorId`), new comment id | Yes |
| 8 | Reply posted on the lesson page | Same function, `parentId` not null; parent checked at `:417-428` | Any person with access (Student, Instructor, Platform Admin) | **Author of the question**, other repliers, Instructor (if a Student replies) | `parent` row (with `userId` of the question author), `body`, `lessonId`, `course` | Yes, if the replier is not the question author |
| 9 | Instructor answers from the Unanswered Questions queue | `createComment` `app/routes/instructor.questions.tsx:118` (insert `:152`), called from `action` `:188` at `:211` | Instructor or Platform Admin | **Author of the question** (a Student) | `question` (id, `userId`, `lessonId`, `body`), `course` (`courseId`, `courseTitle`, `courseSlug`, `instructorId`), replier id | Yes |
| 10 | Comment edited | `updateComment` `courses.$slug.lessons.$lessonId.tsx:437` (update `:451`), called at `:923` | Author | Repliers on that question | `commentId`, new `body`, `editedAt` | Yes, but low value |
| 11 | Comment removed by a moderator | `deleteComment` `courses.$slug.lessons.$lessonId.tsx:459` (update `:471`), called at `:935` | Author, or staff (`access.isStaff`) | **Author**, when staff removes it | `existing` row (author `userId`, `lessonId`), actor `userId`, `isStaff` | Yes, only when actor ≠ author |

A question is "unanswered" when no live reply exists from the course Instructor or a Platform Admin (`getUnansweredQuestions`, `instructor.questions.tsx:42-97`). The queue marks a question as stale after 3 days (`STALE_AFTER_DAYS`, `:160`). Nothing sends a reminder.

### A4. Learning progress and quizzes

| # | Event | Where | Actor | Could care | Data in scope | Actor ≠ recipient? |
|---|---|---|---|---|---|---|
| 12 | Quiz attempt scored (pass or fail) | `computeResult` `courses.$slug.lessons.$lessonId.tsx:531` (insert `:602`), called at `:970` | Student | Student (result), Instructor (Student progress) | `attempt.id`, `quizId`, `userId`, `score`, `passed`, `grade`, `totalCorrect`, `totalQuestions` | Instructor: yes. Student: no (the Student sees the result on screen) |
| 13 | Lesson marked complete | `markLessonComplete` `courses.$slug.lessons.$lessonId.tsx:218`, called at `:948` | Student | Instructor; Student (streaks, next lesson) | `userId`, `lessonId`, `completedAt` | Instructor: yes |
| 14 | Lesson started (first view) | `markLessonInProgress` `courses.$slug.lessons.$lessonId.tsx:245`, called from the loader at `:735` | Student | Nobody, as a notification | `userId`, `lessonId` | No. A loader writes it on each view |
| 15 | Video watch event | `action` `app/routes/api.video-tracking.ts:15`, insert at `:30` | Student | Student: the derived "Watch Limit reached" (see B8) | `userId`, `lessonId`, `eventType`, `positionSeconds` | No |
| 16 | Course rated, or rating changed | `rateCourse` `app/routes/courses.$slug.tsx:335` (update `:356`, insert `:364`), called at `:613` | Student | **Instructor** | `userId`, `courseId`, new `rating`, old rating from `findRating` (`:305`) | Yes |

Fact for the quiz event: `passed` uses a fixed rule `scoreValue > 0.7` (`:599`). It does not use `quizzes.passingScore`. A "you passed" notification would show the same result as the screen, so both would be wrong in the same way.

### A5. Course content (Instructor and Platform Admin)

| # | Event | Where | Actor | Could care | Data in scope | Actor ≠ recipient? |
|---|---|---|---|---|---|---|
| 17 | Course status changed by its Instructor (Draft, Published, Archived) | `updateCourseStatus` `app/routes/instructor.$courseId.tsx:154`, called at `:696` | Instructor (or Platform Admin) | Enrolled Students (course archived), Platform Admin (new course published), all Students (new course) | `courseId`, new `status`, old status from `course` (`:664`) | Yes |
| 18 | Course status changed by a Platform Admin | `updateCourseStatus` `app/routes/admin.courses.tsx:76`, called from `action` `:120` at `:142` | Platform Admin | **Instructor** (my course was unpublished or archived), enrolled Students | `courseId`, new `status`. The old status is not loaded | Yes |
| 19 | Module added | `createModule` `instructor.$courseId.tsx:207`, called at `:723` | Instructor | Enrolled Students (new content) | `courseId`, `title`, position | Yes |
| 20 | Lesson added | `createLesson` `instructor.$courseId.tsx:265` (insert `:281`), called at `:762` | Instructor | Enrolled Students (new content) | `moduleId`, `title`. Content, video and duration are null at this point (`:762`) | Yes |
| 21 | Lesson content or video set | `updateLesson` `app/routes/instructor.$courseId.lessons.$lessonId.tsx:66` (update `:86`), intent at `:207` | Instructor | Enrolled Students (lesson is ready to watch) | `lessonId`, `content`, `videoUrl`, `durationMinutes`, `githubRepoUrl` | Yes |
| 22 | Lesson or module deleted | `deleteLesson` `instructor.$courseId.tsx:304` (called `:840`), `deleteModule` `:236` (called `:749`) | Instructor | Students with progress on that content | `lessonId` or `moduleId`, `courseId` | Yes |
| 23 | Quiz saved or deleted (all attempts removed) | `deleteQuiz` `app/routes/instructor.$courseId.lessons.$lessonId.quiz.tsx:201`, called at `:402` (save) and `:428` (delete) | Instructor | **Students who attempted the quiz**: their `quiz_attempts` and `quiz_answers` rows are deleted (`:214-217`) | `lessonId`, quiz id, new quiz title and `passingScore` | Yes |
| 24 | Course price or PPP setting changed | `updateCoursePrice` `instructor.$courseId.tsx:176` (called `:712`), `updateCoursePppEnabled` `:185` (called `:718`) | Instructor | Platform Admin. (Students have no wishlist, so nobody else) | `courseId`, new `price` (cents) or `pppEnabled` | Yes, low value |
| 25 | Course created (as Draft) | `createCourse` `app/routes/instructor.new.tsx:46`, `action` `:112` | Instructor | Platform Admin | course row (title, slug, `instructorId`, `categoryId`) | Yes, low value |

Lessons and modules have no publish state of their own (no `status` column on `modules` or `lessons`). A lesson that the Instructor adds to a Published course is visible at once, with no content. So "new lesson published" has no single moment in the code. Events 20 and 21 are the nearest moments.

### A6. Accounts

| # | Event | Where | Actor | Could care | Data in scope | Actor ≠ recipient? |
|---|---|---|---|---|---|---|
| 26 | Role changed by a Platform Admin (for example Student to Instructor) | `updateUserRole` `app/routes/admin.users.tsx:60`, called from `action` `:98` at `:128` | Platform Admin | **The user whose role changed** | `userId`, new `role` | Yes |
| 27 | Name or email changed by a Platform Admin | `updateUser` `admin.users.tsx:46`, called at `:122` | Platform Admin | **The user** (security: email changed) | `userId`, `name`, `email` | Yes |
| 28 | Account created | `action` `app/routes/signup.tsx:41`, insert at `:77` | Student | Student (welcome) | `newUser` (id, name, email) | No |

Not candidates: own profile edit (`app/routes/settings.tsx:90`, actor = recipient), category create, update and delete (`app/routes/admin.categories.tsx:90`, `:110`, `:132`, no audience), course title, description and sales copy edits (`instructor.$courseId.tsx:145`, `:163`), and lesson reorder or move (`:242`, `:318`).

## B. Events that the glossary implies but the code does not have

| # | Event | Glossary source | State in code | Could care | Actor ≠ recipient? |
|---|---|---|---|---|---|
| B1 | Refund Request approved | "Approved Refund Request" | `RefundStatus.Approved` exists (`schema.ts:36`), and columns `resolvedAt`, `resolvedByUserId`, `amountRefunded` exist (`schema.ts:246-251`). No code writes them | **Buyer**, Instructor | Yes (Platform Admin decides) |
| B2 | Refund Request declined | "Declined Refund Request" | `RefundStatus.Declined` exists (`schema.ts:37`). No code writes it | **Buyer** (may raise a new request) | Yes |
| B3 | Enrollment lapsed | "Lapsed", "Approved Refund Request" | No code deletes or ends an Enrollment. `enrollments` has no end column | **Student**, Instructor | Yes |
| B4 | Unclaimed Seats voided after a Team Licence refund | "Approved Refund Request" | No code. `coupons` has no voided state | **Team Admin** | Yes |
| B5 | Pending Refund created | "Pending Refund" | No state. The `refunds` table holds the Refund Request; it has no column for the money status | Buyer, Platform Admin | Yes |
| B6 | Refund issued | "Issued Refund" | No state, no payment provider | **Buyer** | Yes |
| B7 | Refund failed | "Failed Refund" | No state | **Platform Admin** (must act), buyer | Yes |
| B8 | Watch Limit reached (no more Refund possible) | "Watch Limit" | Derived only. The limit is checked at request time (`courses.$slug.refund.ts:197`, 2 hours). Nothing records the moment it is crossed | Student | No (system event) |
| B9 | Refund window closes soon | (14-day rule) | `REFUND_WINDOW_DAYS = 14` (`courses.$slug.refund.ts:22`). Time-based. No scheduler exists | Buyer | No (system event) |
| B10 | Course completed | Enrollment | `enrollments.completedAt` exists (`schema.ts:134`) and pages read it (`app/routes/dashboard.tsx:213`). No code writes it | Student, Instructor | Instructor: yes |
| B11 | Question waiting too long | (Unanswered Questions queue) | Stale flag at render time only (`instructor.questions.tsx:233`). Time-based | Instructor | No (system event) |
| B12 | All Seats on a Team Licence claimed | "Unclaimed Seat", "Claimed Seat" | Derived from `coupons.redeemedAt` after event 5 | Team Admin | Yes |

## Findings that affect the notification design

1. **The decision side of refunds has no code.** Event 6 (Refund Request opened) is the only refund write. B1, B2 and B5–B7 need new code before they can trigger a notification. The schema also mixes the Refund Request and the Refund in one `refunds` table, so Refund states (pending, issued, failed) have no place to live.
2. **The strongest "actor ≠ recipient" events in the code today**: Refund Request opened (to Platform Admin), Seat claimed (to Team Admin), question posted (to Instructor), Instructor reply (to the Student), course rated (to Instructor), course status changed by a Platform Admin (to Instructor), role changed (to the user).
3. **Two write sites for comments.** `createComment` exists twice: `courses.$slug.lessons.$lessonId.tsx:404` and `instructor.questions.tsx:118`. A notification hook must cover both, or the two must become one function first.
4. **Two write sites for course status.** `updateCourseStatus` exists twice: `instructor.$courseId.tsx:154` and `admin.courses.tsx:76`. Only the first has the old status in scope.
5. **Notification stubs already exist.** `buildReversalEmail` (`courses.$slug.refund.ts:92`) logs a message. `enrollUser` has a `sendEmail` flag with the comment "Would send welcome email here" (`courses.$slug.purchase.tsx:173-175`); the only caller passes `false`.
6. **Gap found on the way.** `redeemCoupon` (`redeem.$code.tsx:41`) does not check for an Open Refund Request on the Team Licence. `GLOSSARY.md` says that Unclaimed Seats cannot be claimed while a Refund Request is open. This is not a notification topic, but a Seat-claimed notification would make the gap more visible.
7. **Quiz deletion removes Student results** (event 23). If the feed links to a quiz result, the link can break when the Instructor saves the quiz again.
8. **Feature ideas list.** `_internal/feature-ideas.md:30` already names "In-App Notifications — bell icon with unread count for announcements, quiz results, coupon activity".

## Count

- 28 events in the code now (section A). Events 10, 14, 24 and 25 are weak candidates.
- 12 events that the glossary or the schema implies but the code does not have (section B).
