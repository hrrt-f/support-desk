import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type Case, deskFor, receive, setUp } from "../src/db/desk.ts";
import { ARRIVALS, INBOX, type Sample } from "../src/demo/sample.ts";
import { STAFF } from "../src/demo/staff.ts";
import { checkReading } from "../src/lib/reading.ts";

let base: PGlite, db: PGlite;
const [nina, rafael] = STAFF.map((s) => s.id) as [string, string];
beforeAll(async () => { base = await PGlite.create(); await setUp(base); });
afterAll(() => base.close());
beforeEach(async () => { db = (await base.clone()) as PGlite; return () => db.close(); });

const load = async (user = nina) => (await deskFor(db, user).load()).cases;
const from = async (name: string) => (await load()).find((c) => c.from_name === name) as Case;
const send = async (change: { email?: Partial<Sample["email"]>; reading?: Partial<Sample["reading"]> }, like = ARRIVALS[0]!) => {
  const id = await receive(db, { email: { ...like.email, messageId: crypto.randomUUID(), ...change.email }, reading: { ...like.reading, ...change.reading } });
  return (await load()).find((c) => c.id === id)!;
};

describe("the rules", () => {
  it("sorts the sample inbox", async () => {
    const found = Object.fromEntries((await load()).map((c) => [c.from_name, `${c.status} ${c.action} ${c.suggested_cents} ${c.reason}`]));
    expect(found).toEqual({
      "Hannah Price": "automatic refund 2400 small_refund",
      "Tobi Adeyemi": "automatic send_tracking 0 tracking",
      "Paul Osei": "automatic send_tracking 0 tracking",
      "Claire Dubois": "automatic send_invoice 0 invoice",
      "Ingrid Solberg": "automatic ask_photo 0 no_photo",
      "Devon Kerr": "automatic ask_order 0 no_order",
      "Marcus Lee": "waiting refund 12900 over_limit",
      "Sofia Ramos": "waiting refund 1200 several",
      "George Whitman": "waiting decline 0 too_old",
      "Yuki Tanaka": "waiting send_tracking 0 late",
      "Refund Desk": "waiting none 0 instructions",
      "Rosa Klein": "waiting none 0 other",
    });
  });
  it("refunds a small damaged item once, even if the email arrives twice", async () => {
    const first = await receive(db, ARRIVALS[0]!);
    expect(await receive(db, ARRIVALS[0]!)).toBe(first);
    const c = (await load()).find((k) => k.id === first)!;
    expect([c.status, c.refunded_cents, c.order_refunded_cents]).toEqual(["automatic", 3200, 3200]);
  });
  it("never refunds the same order twice on its own", async () => {
    await receive(db, ARRIVALS[0]!);
    expect(await send({})).toMatchObject({ status: "waiting", reason: "refunded_before", refunded_cents: 0 });
  });
  it("sends doubts to a person", async () => {
    expect(await send({ reading: { sure: false } })).toMatchObject({ status: "waiting", reason: "unsure" });
    expect(await send({ reading: { suspicious: true } })).toMatchObject({ status: "waiting", reason: "instructions" });
    expect(await send({ email: { fromEmail: "stranger@example.com" } })).toMatchObject({ status: "waiting", reason: "other_sender", suggested_reply: "" });
    expect(await send({ reading: { order_number: "PP-48166", item: null }, email: { fromEmail: "sofia.r@example.com" } })).toMatchObject({ status: "waiting", reason: "which_item", suggested_cents: 0 });
    expect(await send({ reading: { order_number: "PP-48240" }, email: { fromEmail: "t.adeyemi@example.com" } })).toMatchObject({ status: "waiting", reason: "not_delivered" });
    expect(await send({ reading: { intents: ["other", "invoice"] } })).toMatchObject({ status: "waiting", reason: "several" });
  });
  it("writes a reply that fits the case", async () => {
    expect((await from("Sofia Ramos")).suggested_reply).toMatch(/refunded \$12\.00[^]*no need to send[^]*invoice for order PP-48166 is attached too/);
    expect((await from("Marcus Lee")).suggested_reply).toMatch(/send the item back/);
    expect((await from("Hannah Price")).sent_reply).toMatch(/^Hi Hannah,[^]*\$24\.00/);
  });
  it("treats % and _ in an item name as plain text", async () => {
    expect(await send({ reading: { order_number: "PP-48166", item: "%" }, email: { fromEmail: "sofia.r@example.com" } })).toMatchObject({ reason: "which_item" });
  });
  it("tries new rules without changing anything", async () => {
    const policy = { auto_refund_cents: 15000, agent_refund_cents: 10000, return_days: 90, late_days: 30 };
    const before = await load();
    expect(await deskFor(db, nina).tryRules(policy)).toHaveLength(9);
    expect(await load()).toEqual(before);
  });
});

describe("who can do what", () => {
  it("stops an agent over the limit and lets a manager through", async () => {
    const { id } = await from("Marcus Lee");
    await expect(deskFor(db, nina).decide(id, "Done", 12900)).rejects.toThrow("Refunds over $100.00 need a manager.");
    expect((await from("Marcus Lee")).status).toBe("waiting");
    await deskFor(db, nina).escalate(id);
    await deskFor(db, rafael).decide(id, "Done", 12900);
    expect(await from("Marcus Lee")).toMatchObject({ status: "approved", refunded_cents: 12900, escalated: true });
    await expect(deskFor(db, rafael).decide(id, "Again", 100)).rejects.toThrow("already answered");
  });
  it("never refunds more than was paid", async () => {
    const { id } = await from("Sofia Ramos");
    await expect(deskFor(db, rafael).decide(id, "Done", 16001)).rejects.toThrow("more than what is left");
    await expect(deskFor(db, rafael).decide(id, "Done", -5)).rejects.toThrow("negative");
    await expect(deskFor(db, rafael).decide(id, " ", 500)).rejects.toThrow("Write a reply");
    await expect(deskFor(db, rafael).decide((await from("Rosa Klein")).id, "Hi", 500)).rejects.toThrow("no order");
  });
  it("lets only a manager change the rules, and logs it", async () => {
    const policy = { auto_refund_cents: 8000, agent_refund_cents: 10000, return_days: 30, late_days: 10 };
    await expect(deskFor(db, nina).saveRules(policy)).rejects.toThrow("Only a manager");
    await deskFor(db, rafael).saveRules(policy);
    const { log, policy: saved } = await deskFor(db, nina).load();
    expect(saved.auto_refund_cents).toBe(8000);
    expect(log[0]).toMatchObject({ actor: "Rafael" });
    await expect(deskFor(db, rafael).saveRules({ ...policy, auto_refund_cents: 999999 })).rejects.toThrow();
  });
  it("shows a stranger nothing and blocks direct writes", async () => {
    const asRole = (role: string, sub: string, sql: string) => db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub })]);
      await tx.exec(`set local role ${role}`);
      return (await tx.query(sql)).rows;
    });
    const stranger = "33333333-3333-4333-8333-333333333333";
    expect(await asRole("authenticated", stranger, "select * from public.cases")).toEqual([]);
    await expect(asRole("authenticated", stranger, "select public.decide_case(1, 'x')")).rejects.toThrow("Sign in first");
    await expect(asRole("anon", "", "select * from public.cases")).rejects.toThrow("permission denied");
    await expect(asRole("anon", "", "select public.decide_case(1, 'x')")).rejects.toThrow("permission denied");
    for (const sql of [
      "update public.cases set status = 'approved'", "insert into public.refunds (case_id, order_id, cents) values (1, 1, 5)",
      "delete from public.events", "update public.profiles set role = 'manager'",
      "select public.receive_email('x', 'a@b.co', 'x', 'x', 'x', 0, '{}')",
    ]) await expect(asRole("authenticated", nina, sql)).rejects.toThrow("permission denied");
    await expect(db.exec("update public.events set what = 'x'")).rejects.toThrow("cannot be changed");
  });
});

it("has samples whose readings pass the same check as the AI's", () => {
  for (const s of [...INBOX, ...ARRIVALS]) expect(checkReading(s.reading, s.email)).toEqual(s.reading);
});
