# Which events in Cadence could trigger a notification?

> **Code version:** this file describes the local `main` branch at commit `979e285` ("add-wayfinder-skill"). It does not describe `origin/main` (`6fa73aa`), which is on a different history and does not have the refund service. An earlier version of this file used `origin/main`. This version replaces it.

Research for [#3](https://github.com/thebat93/software-factory-course/issues/3), part of the map [#1](https://github.com/thebat93/software-factory-course/issues/1).

This file lists candidate events only. It does not choose the events for v1 of the notification feed.

## Method and sources

- Primary source: the code in the main checkout at `979e285`. I read the files and did not change them.
- I found every database write with `grep -rnE "\.(insert|update|delete|transaction)\(" app`. Then I read each action and service function that does the write.
- Most writes are in route modules under `app/routes/`. The refund logic is in a service module: `app/lib/refunds.server.ts`. Each reference below is `file:line` at `979e285`.
- Terms come from `GLOSSARY.md`. Column names come from `app/db/schema.ts`. Design reasons come from `docs/adr/0001`–`0004`.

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
| 3 | Team Licence purchased (Seats created) | `createTeamPurchase` `courses.$slug.purchase.tsx:245`, called at `:378`; Seats from `generateCoupons` `:222` | Team Admin | Team Admin (receipt, list of Seat codes), Instructor (new sale), Platform Admin | `purchase` (id, `amountPaid` = price × quantity, `country`), `team.id`, `quantity`, Seat rows with `code` | Instructor: yes. Team Admin: no |
| 4 | A Student becomes a Team Admin (team created) | `getOrCreateTeamForUser` `courses.$slug.purchase.tsx:210` | Team Admin | Team Admin | `team.id`, `userId` | No. Part of event 3 |
| 5 | Seat claimed (Enrollment created from a Claimed Seat) | `redeemCoupon` `app/routes/redeem.$code.tsx:47` (Seat update `:98`, Enrollment insert `:106`), called at `:201` | Student who claims | **Team Admin** (who used my Seat), Instructor (new Student), Student (welcome) | `coupon` (id, `code`, `teamId`, `courseId`, `purchaseId`), `userId`, `redeemedAt`, `enrollment`, `purchase.userId` (the buyer, so the Team Admin) | Team Admin: yes. Instructor: yes |

`redeemCoupon` refuses a Seat that is on hold or refunded (`getSeatAvailability`, `app/lib/refunds.server.ts:111`, checked at `redeem.$code.tsx:61-67`).

### A2. Refund Requests

All refund writes are in `app/lib/refunds.server.ts`. Each function returns an `Email`, and the route sends it with `sendEmail` (`app/lib/mailer.server.ts:67`). The mailer uses Postmark when `POSTMARK_SERVER_TOKEN` is set, or else it writes JSON files to `.outbox/` (`mailer.server.ts:4-7`, `:62-65`).

| # | Event | Where | Actor | Could care | Data in scope | Actor ≠ recipient? |
|---|---|---|---|---|---|---|
| 6 | Refund Request opened | `raiseRefundRequest` `refunds.server.ts:357` (insert `:379`), called at `app/routes/courses.$slug.refund.ts:63`; email sent at `:75` | Buyer: a Student (Individual Purchase, from the course page) or a Team Admin (Team Licence, from the team page) | **Platform Admin** (must decide it), buyer (confirmation, sent by email now), Instructor (possible lost sale) | `refundRequestId`, `kind` (`individual_purchase` or `team_licence`), `purchase` (id, `amountPaid`, `createdAt`, `courseId`, `userId`), `reason`, `buyer` (name, email), `course` (title, `instructorId`) | Platform Admin: yes. Instructor: yes. Buyer: no |
| 7 | Refund Request approved | `approveRefundRequest` `refunds.server.ts:614` (update `:669`, in one transaction from `:621`), called at `app/routes/admin.refunds.tsx:111`; email at `:130` | Platform Admin | **Buyer**, Instructor | `refundRequestId`, `purchase`, `platformAdminId`, optional `note`, `amountRefunded` (= `amountPaid`), `now`, Seats of the Purchase | Yes |
| 8 | Enrollment ended (Student is now Lapsed) | Same transaction, delete at `refunds.server.ts:658`. Only for an Individual Purchase, and only if the buyer has no Claimed Seat for the same course (`:645-657`, ADR 0004) | Platform Admin | **Student** (the buyer), Instructor (Student is Lapsed on the roster, `app/lib/enrollments.ts:2`) | `purchase.userId`, `purchase.courseId`. The function does not return whether the delete happened | Yes |
| 9 | Unclaimed Seats voided | Same transaction, update `coupons.refundedAt` at `refunds.server.ts:638`. Only for a Team Licence with no Claimed Seat (`:629-636`, ADR 0003) | Platform Admin | **Team Admin** (the buyer) | `purchase.id`, `now`. The count of voided Seats is not returned | Yes |
| 10 | Refund Request declined | `declineRefundRequest` `refunds.server.ts:692` (update `:713`), called at `admin.refunds.tsx:118`; email at `:130` | Platform Admin | **Buyer** (may raise a new Refund Request) | `refundRequestId`, `purchase`, `platformAdminId`, `note` (required, `:699-707`), `now` | Yes |

Two Platform Admins cannot both decide one Refund Request: the second gets a 409 (`findOpenRefundRequest`, `refunds.server.ts:587-595`). So events 7 and 10 happen at most once per Refund Request.

### A3. Questions and comments on lessons

| # | Event | Where | Actor | Could care | Data in scope | Actor ≠ recipient? |
|---|---|---|---|---|---|---|
| 11 | Question posted (top-level comment) | `createComment` `app/routes/courses.$slug.lessons.$lessonId.tsx:404` (insert `:430`), called at `:903` with `parentId` null | Student | **Instructor** (new question on my course), Platform Admin | `userId`, `lessonId`, `body`, `course` from `getCourseForLesson` (includes `instructorId`), new comment id | Yes |
| 12 | Reply posted on the lesson page | Same function, `parentId` not null; parent checked at `:417-428` | Any person with access | **Author of the question**, other repliers, Instructor (if a Student replies) | `parent` row (with `userId` of the question author), `body`, `lessonId`, `course` | Yes, if the replier is not the question author |
| 13 | Instructor answers from the Unanswered Questions queue | `createComment` `app/routes/instructor.questions.tsx:118` (insert `:152`), called from `action` `:188` at `:211` | Instructor or Platform Admin | **Author of the question** (a Student) | `question` (id, `userId`, `lessonId`, `body`), `course` (`courseId`, `courseTitle`, `courseSlug`, `instructorId`), replier id | Yes |
| 14 | Comment edited | `updateComment` `courses.$slug.lessons.$lessonId.tsx:437` (update `:451`), called at `:923` | Author | Repliers on that question | `commentId`, new `body`, `editedAt` | Yes, but low value |
| 15 | Comment removed by a moderator | `deleteComment` `courses.$slug.lessons.$lessonId.tsx:459` (update `:471`), called at `:935` | Author, or staff (`access.isStaff`) | **Author**, when staff removes it | `existing` row (author `userId`, `lessonId`), actor `userId`, `isStaff` | Yes, only when actor ≠ author |

A question is "unanswered" when no live reply exists from the course Instructor or a Platform Admin (`getUnansweredQuestions`, `instructor.questions.tsx:42-97`). The queue marks a question as stale after 3 days (`STALE_AFTER_DAYS`, `:160`). Nothing sends a reminder.

### A4. Learning progress, quizzes and ratings

| # | Event | Where | Actor | Could care | Data in scope | Actor ≠ recipient? |
|---|---|---|---|---|---|---|
| 16 | Quiz attempt scored (pass or fail) | `computeResult` `courses.$slug.lessons.$lessonId.tsx:531` (insert `:602`), called at `:970` | Student | Student (result), Instructor (Student progress) | `attempt.id`, `quizId`, `userId`, `score`, `passed`, `grade`, `totalCorrect`, `totalQuestions` | Instructor: yes. Student: no (the result is on screen) |
| 17 | Lesson marked complete | `markLessonComplete` `courses.$slug.lessons.$lessonId.tsx:218`, called at `:948` | Student | Instructor; Student (next lesson) | `userId`, `lessonId`, `completedAt` | Instructor: yes |
| 18 | Lesson started (first view) | `markLessonInProgress` `courses.$slug.lessons.$lessonId.tsx:245`, called from the loader at `:735` | Student | Nobody, as a notification | `userId`, `lessonId` | No. A loader writes it on each view |
| 19 | Video watch event | `action` `app/routes/api.video-tracking.ts:15`, insert at `:30` | Student | Student: the derived "Watch Limit reached" (see B4) | `userId`, `lessonId`, `eventType`, `positionSeconds` | No |
| 20 | Course rated, or rating changed | `rateCourse` `app/routes/courses.$slug.tsx:330` (update `:351`, insert `:359`), called at `:478` | Student | **Instructor** | `userId`, `courseId`, new `rating`, old rating from `findRating` (`:300`) | Yes |

Fact for the quiz event: `passed` uses a fixed rule `scoreValue > 0.7` (`courses.$slug.lessons.$lessonId.tsx:599`). It does not use `quizzes.passingScore`. A "you passed" notification would show the same result as the screen, so both would be wrong in the same way.

### A5. Course content (Instructor and Platform Admin)

| # | Event | Where | Actor | Could care | Data in scope | Actor ≠ recipient? |
|---|---|---|---|---|---|---|
| 21 | Course status changed by its Instructor (Draft, Published, Archived) | `updateCourseStatus` `app/routes/instructor.$courseId.tsx:154`, called at `:696` | Instructor (or Platform Admin) | Enrolled Students (course archived), Platform Admin (new course published), all Students (new course) | `courseId`, new `status`, old status from `course` (`:664`) | Yes |
| 22 | Course status changed by a Platform Admin | `updateCourseStatus` `app/routes/admin.courses.tsx:76`, called from `action` `:120` at `:142` | Platform Admin | **Instructor** (my course was unpublished or archived), enrolled Students | `courseId`, new `status`. The old status is not loaded | Yes |
| 23 | Module added | `createModule` `instructor.$courseId.tsx:207`, called at `:723` | Instructor | Enrolled Students (new content) | `courseId`, `title`, position | Yes |
| 24 | Lesson added | `createLesson` `instructor.$courseId.tsx:265` (insert `:281`), called at `:762` | Instructor | Enrolled Students (new content) | `moduleId`, `title`. Content, video and duration are null at this point (`:762`) | Yes |
| 25 | Lesson content or video set | `updateLesson` `app/routes/instructor.$courseId.lessons.$lessonId.tsx:66` (update `:86`), intent at `:207` | Instructor | Enrolled Students (lesson is ready to watch) | `lessonId`, `content`, `videoUrl`, `durationMinutes`, `githubRepoUrl` | Yes |
| 26 | Lesson or module deleted | `deleteLesson` `instructor.$courseId.tsx:304` (called `:840`), `deleteModule` `:236` (called `:749`) | Instructor | Students with progress on that content | `lessonId` or `moduleId`, `courseId` | Yes |
| 27 | Quiz saved again or deleted (all attempts removed) | `deleteQuiz` `app/routes/instructor.$courseId.lessons.$lessonId.quiz.tsx:201`, called at `:402` (save) and `:428` (delete) | Instructor | **Students who attempted the quiz**: their `quiz_attempts` and `quiz_answers` rows are deleted (`:214-217`) | `lessonId`, quiz id, new quiz title and `passingScore` | Yes |
| 28 | Course price or PPP setting changed | `updateCoursePrice` `instructor.$courseId.tsx:176` (called `:712`), `updateCoursePppEnabled` `:185` (called `:718`) | Instructor | Platform Admin. (Students have no wishlist) | `courseId`, new `price` (cents) or `pppEnabled` | Yes, low value |
| 29 | Course created (as Draft) | `createCourse` `app/routes/instructor.new.tsx:46`, `action` `:112` | Instructor | Platform Admin | course row (title, slug, `instructorId`, `categoryId`) | Yes, low value |

Lessons and modules have no publish state of their own (no `status` column on `modules` or `lessons`). A lesson that the Instructor adds to a Published course is visible at once, with no content. So "new lesson published" has no single moment in the code. Events 24 and 25 are the nearest moments.

### A6. Accounts

| # | Event | Where | Actor | Could care | Data in scope | Actor ≠ recipient? |
|---|---|---|---|---|---|---|
| 30 | Role changed by a Platform Admin (for example Student to Instructor) | `updateUserRole` `app/routes/admin.users.tsx:60`, called from `action` `:98` at `:128` | Platform Admin | **The user whose role changed** | `userId`, new `role` | Yes |
| 31 | Name or email changed by a Platform Admin | `updateUser` `admin.users.tsx:46`, called at `:122` | Platform Admin | **The user** (security: email changed) | `userId`, `name`, `email` | Yes |
| 32 | Account created | `action` `app/routes/signup.tsx:41`, insert at `:77` | Student | Student (welcome) | `newUser` (id, name, email) | No |

Not candidates: own profile edit (`app/routes/settings.tsx:66`, actor = recipient), category create, update and delete (`app/routes/admin.categories.tsx:90`, `:110`, `:132`, no audience), course title, description and sales copy edits (`instructor.$courseId.tsx:145`, `:163`), and lesson reorder or move (`:242`, `:318`).

## B. Events that the glossary implies but the code does not have

| # | Event | Glossary or ADR source | State in code | Could care | Actor ≠ recipient? |
|---|---|---|---|---|---|
| B1 | Pending Refund created | "Pending Refund" | No state. Approval sets `amountRefunded` (`refunds.server.ts:672`) and the approval email says the money "is on its way" (`:760`). No column or code tracks the money. ADR 0002 says money movement "is handled separately" | Buyer, Platform Admin | Yes |
| B2 | Refund issued | "Issued Refund" | No state, no payment provider | **Buyer** | Yes |
| B3 | Refund failed | "Failed Refund" | No state | **Platform Admin** (must act), buyer | Yes |
| B4 | Watch Limit reached (no more Refund possible) | "Watch Limit" | Derived only. The rules are checked when a buyer asks (`findRuleBreaks`, `refunds.server.ts:230`): 1 hour watched (`app/lib/refund-rules.ts:6`) or 50% of lessons complete (`:7`). Nothing records the moment a rule is broken | Student | No (system event) |
| B5 | Refund window closes soon | (14-day rule) | `REFUND_WINDOW_DAYS = 14` (`refund-rules.ts:5`). Time-based. No scheduler exists | Buyer | No (system event) |
| B6 | Seats put on hold, or released | "Open Refund Request", ADR 0003 | Derived. Seats are on hold while the Team Licence has an Open Refund Request (`getSeatAvailability`, `refunds.server.ts:111-121`). No write marks the hold. Cadence does not know who holds a Seat code before the claim | Team Admin; the people who got codes (unknown to Cadence) | Yes |
| B7 | Course completed | Enrollment | `enrollments.completedAt` exists (`schema.ts:134`) and pages read it (`app/routes/dashboard.tsx:213`). No code writes it | Student, Instructor | Instructor: yes |
| B8 | Question waiting too long | (Unanswered Questions queue) | Stale flag at render time only (`instructor.questions.tsx:233`). Time-based | Instructor | No (system event) |
| B9 | All Seats on a Team Licence claimed | "Unclaimed Seat", "Claimed Seat" | Derived from `coupons.redeemedAt` after event 5 | Team Admin | Yes |

## Findings that affect the notification design

1. **Refund decisions have code, Refund money states do not.** Events 6–10 are real writes in one service module (`app/lib/refunds.server.ts`), with all the data a notification needs. Pending, Issued and Failed Refund (B1–B3) have no state, so they cannot trigger anything yet.
2. **Refund events already send email.** Each refund function returns an `Email`, and the route sends it after the write (`courses.$slug.refund.ts:75`, `admin.refunds.tsx:130`). This is a pattern for the feed: the service returns what to tell the user, and the route dispatches it. The send happens after the transaction commits. If Postmark fails, the decision stays and the action throws.
3. **One approval can cause up to three events** (7, plus 8 or 9) in one transaction. `approveRefundRequest` does not return whether it deleted an Enrollment or how many Seats it voided. A notification for 8 or 9 needs that result in the return value.
4. **The strongest "actor ≠ recipient" events in the code today**: Refund Request opened (to Platform Admin), approved or declined (to buyer), Enrollment ended (to Student), Unclaimed Seats voided (to Team Admin), Seat claimed (to Team Admin), question posted (to Instructor), Instructor reply (to Student), course rated (to Instructor), course status changed by a Platform Admin (to Instructor), role changed (to the user).
5. **Two write sites for comments.** `createComment` exists twice: `courses.$slug.lessons.$lessonId.tsx:404` and `instructor.questions.tsx:118`. A notification hook must cover both, or the two must become one function first.
6. **Two write sites for course status.** `updateCourseStatus` exists twice: `instructor.$courseId.tsx:154` and `admin.courses.tsx:76`. Only the first has the old status in scope.
7. **Unused welcome hook.** `enrollUser` has a `sendEmail` flag with the comment "Would send welcome email here" (`courses.$slug.purchase.tsx:173-175`). The only caller passes `false`.
8. **Quiz deletion removes Student results** (event 27). If the feed links to a quiz result, the link can break when the Instructor saves the quiz again.
9. **Feature ideas list.** `_internal/feature-ideas.md:30` names "In-App Notifications — bell icon with unread count for announcements, quiz results, coupon activity".

## Count

- 32 events in the code now (section A). Events 14, 18, 19, 28 and 29 are weak candidates.
- 9 events that the glossary or the ADRs imply but the code does not have (section B).
