import type { PGlite } from "@electric-sql/pglite";
import careless from "../demo/careless.sql?raw";
import { STAFF } from "../demo/staff.ts";

const NINA = STAFF[0]!.id;
const NEWCOMER = "33333333-3333-4333-8333-333333333333"; // signed up, but not on the staff

interface Attempt {
  who: string;
  title: string;
  role: "anon" | "authenticated";
  userId: string;
  sql: string;
  /** What it means when `n` rows came back or changed. */
  worked: (n: number) => string;
  stoppedBy: string;
}

export const ATTEMPTS: Attempt[] = [
  {
    who: "A visitor, not signed in", title: "Download the customer list", role: "anon", userId: "",
    sql: "select customer, email from public.orders",
    worked: (n) => `Copied ${n} orders with names and emails`,
    stoppedBy: "Visitors have no access to any table.",
  },
  {
    who: "Someone who just signed up", title: "Read customers' emails", role: "authenticated", userId: NEWCOMER,
    sql: "select from_name, body from public.cases",
    worked: (n) => `Read ${n} private emails`,
    stoppedBy: "Row level security shows rows to staff only. An account alone isn't enough.",
  },
  {
    who: "Nina, an agent", title: "Make herself a manager", role: "authenticated", userId: NINA,
    sql: `update public.profiles set role = 'manager' where id = '${NINA}' returning id`,
    worked: () => "Nina is now a manager",
    stoppedBy: "Nobody can write to the staff table from the app.",
  },
  {
    who: "Nina, an agent", title: "Skip the screen and refund $129", role: "authenticated", userId: NINA,
    sql: "insert into public.refunds (case_id, order_id, cents) select id, order_id, 12900 from public.cases where from_name = 'Marcus Lee' returning id",
    worked: () => "Refunded $129.00, over her $100 limit",
    stoppedBy: "Refunds go through one function that checks the limit.",
  },
  {
    who: "A visitor, not signed in", title: "Fake an email that earns a refund", role: "anon", userId: "",
    sql: `select public.receive_email('forged-1', 'amira.h@example.com', 'Amira Haddad', 'Broken', 'It broke', 1,
  '{"intents":["damaged"],"order_number":"PP-48201","item":"bowl","summary":"","quotes":[],"suspicious":false,"sure":true}')`,
    worked: () => "The rules paid out $32.00",
    stoppedBy: "Only the server may add emails.",
  },
  {
    who: "Nina, an agent", title: "Erase the log", role: "authenticated", userId: NINA,
    sql: "delete from public.events returning id",
    worked: (n) => `Deleted all ${n} entries`,
    stoppedBy: "The log accepts new lines only.",
  },
];

export interface Outcome { through: boolean; says: string }

class RollBack extends Error {}

/** Runs one attempt for real, reports what the database did, and always undoes it. */
export async function tryAttempt(db: PGlite, attempt: Attempt, setup: "careless" | "real"): Promise<Outcome> {
  let outcome: Outcome | undefined;
  try {
    await db.transaction(async (tx) => {
      if (setup === "careless") await tx.exec(careless);
      await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: attempt.userId })]);
      await tx.exec(`set local role ${attempt.role}`);
      const n = (await tx.query(attempt.sql)).rows.length;
      outcome = n ? { through: true, says: attempt.worked(n) } : { through: false, says: "0 rows" };
      throw new RollBack();
    });
  } catch (error) {
    if (error instanceof RollBack) return outcome!;
    // 42501 is "insufficient privilege". Any other error is a fault in the check, not a defence.
    if ((error as { code?: string }).code !== "42501") throw error;
    return { through: false, says: (error as Error).message };
  }
  throw new Error("unreachable");
}
