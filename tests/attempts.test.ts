import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";
import { ATTEMPTS, tryAttempt } from "../src/db/attempts.ts";
import { deskFor, setUp } from "../src/db/desk.ts";
import { STAFF } from "../src/demo/staff.ts";

it("lets every attempt through a careless setup, none through the real one, and undoes them all", async () => {
  const db = await PGlite.create();
  await setUp(db);
  const before = await deskFor(db, STAFF[1]!.id).load();
  for (const a of ATTEMPTS) {
    expect(await tryAttempt(db, a, "careless"), a.title).toMatchObject({ through: true });
    expect(await tryAttempt(db, a, "real"), a.title).toMatchObject({ through: false });
  }
  expect(await deskFor(db, STAFF[1]!.id).load()).toEqual(before);
  await expect(tryAttempt(db, { ...ATTEMPTS[0]!, sql: "select nope" }, "real")).rejects.toThrow();
  await db.close();
});
