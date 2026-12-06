# Coding standards

## Fail with a thrown response, not a return value

A loader or an action that cannot continue throws. It does not return an
error shape for the component to unpack.

```ts
if (!course) throw data("Course not found", { status: 404 });
```

The route then has one success path. A returned error shape gives every
component a second path to forget about.

## Parse untrusted input with a schema

Form data, search parameters and request bodies get a zod schema before the
values reach any query. Do not read `formData.get("x") as string`. The cast
is a lie the type checker believes.

## Do not write `any`, and do not write `!`

Both switch the type checker off at the exact point you are least sure. If a
value can be missing, narrow it with a check. If you cannot name the type,
the shape is wrong — fix the shape.

## Write a comment only for what the code cannot say

A comment that repeats the code goes stale the first time the code changes,
and then it tells the reader the wrong thing. First make the code say it: a
name such as `listNotesLastEditedFirst`, a return shape such as
`{ bookmarked: boolean }`, or a type. Keep a comment only for a reason, a
gotcha or a domain rule that no name can carry.

## Put an invariant in a type, not in a comment

When a value must not reach some function, make the type checker refuse it.
Text columns carry the brands from `app/lib/text.ts`: `Markdown` goes to
`renderMarkdown` and `renderComment`, and `PlainText` cannot go to either.
Brand a value once, where it comes in (the schema column, or a zod
`.transform(markdown)`). Do not brand it again at the place where it is used.

## Set up test data through the module's functions

A test builds its starting state with the functions the module under test
exports, or with another module's exported functions. When no function
exists, add a builder to `app/test/setup.ts` (`seedUser`,
`seedModuleWithLessons`, `seedPurchase`). Then every test file uses the same
builder. Import the `TestDb` type from there too. `app/test/raw-test-setup.test.ts`
fails when a test file gets a new raw `.insert(` call.
