import { readFileSync, readdirSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { describe, expect, it } from "vitest";

// Tests set up their data through the module's own functions, or through the
// builders in app/test/setup.ts when the module has none. These files are
// older than that rule. Lower a number when you move a file to the builders,
// and delete the entry when it reaches 0. Never raise a number.
const RAW_INSERTS_ALLOWED: Record<string, number> = {
  "app/lib/comments.server.test.ts": 6,
  "app/lib/enrollments.server.test.ts": 2,
  "app/lib/notification-preferences.server.test.ts": 4,
  "app/lib/refunds.server.test.ts": 16,
  "app/lib/seat-claims.server.test.ts": 5,
};

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);

function testFilesOutsideTestDir(): string[] {
  return readdirSync(path.join(repoRoot, "app"), {
    recursive: true,
    encoding: "utf8",
  })
    .map((file) => path.posix.join("app", file.split(path.sep).join("/")))
    .filter((file) => /\.test\.tsx?$/.test(file))
    .filter((file) => !file.startsWith("app/test/"));
}

function countRawInserts(file: string): number {
  const source = readFileSync(path.join(repoRoot, file), "utf8");
  return source.match(/\.insert\(/g)?.length ?? 0;
}

describe("test setup", () => {
  it("adds no raw .insert( calls to test files", () => {
    const overLimit = testFilesOutsideTestDir()
      .map((file) => ({
        file,
        found: countRawInserts(file),
        allowed: RAW_INSERTS_ALLOWED[file] ?? 0,
      }))
      .filter(({ found, allowed }) => found > allowed);

    expect(
      overLimit,
      "Set up test data through the module's functions or app/test/setup.ts builders"
    ).toEqual([]);
  });

  it("keeps the allowance at the real count", () => {
    const stale = Object.entries(RAW_INSERTS_ALLOWED)
      .map(([file, allowed]) => ({
        file,
        allowed,
        found: countRawInserts(file),
      }))
      .filter(({ found, allowed }) => found < allowed);

    expect(stale, "Lower these numbers in RAW_INSERTS_ALLOWED").toEqual([]);
  });
});
