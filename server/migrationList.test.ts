import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MIGRATION_FILES } from "./scripts/applyLegacyMigrations";

// The startup runner applies only the files it lists. A migration added to
// drizzle/migrations but not to MIGRATION_FILES would silently never run on
// a deployed database — this test catches that before it ships.
describe("startup migration list", () => {
  it("lists every SQL file in drizzle/migrations, in order", () => {
    const onDisk = readdirSync(path.resolve(import.meta.dirname, "../drizzle/migrations"))
      .filter((name) => name.endsWith(".sql")).sort().map((name) => `drizzle/migrations/${name}`);
    const listed = MIGRATION_FILES.filter((file) => file.startsWith("drizzle/migrations/"));
    expect(listed).toEqual(onDisk);
  });
});
