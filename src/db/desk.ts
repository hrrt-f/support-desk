import type { PGlite, Transaction } from "@electric-sql/pglite";
import type { Reading } from "../lib/reading.ts";
import { type Sample, INBOX, ORDERS } from "../demo/sample.ts";
import { STAFF } from "../demo/staff.ts";
import shim from "../demo/supabase-shim.sql?raw";
import migration from "../../supabase/migrations/0001_support_desk.sql?raw";

export type Status = "waiting" | "automatic" | "approved" | "closed";
export interface Order { id: number; number: string; email: string; customer: string; lines: { name: string; cents: number }[]; paid_cents: number; tracking: string | null; shipped_at: string | null; delivered_at: string | null }
export interface Case {
  id: number; from_email: string; from_name: string; subject: string; body: string; photos: number; received_at: string; reading: Reading;
  status: Status; action: string; suggested_cents: number; reason: string; suggested_reply: string; sent_reply: string | null; escalated: boolean;
  order: Order | null; refunded_cents: number; order_refunded_cents: number;
}
export interface Policy { auto_refund_cents: number; agent_refund_cents: number; return_days: number; late_days: number }
export interface LogEntry { id: number; case_id: number | null; actor: string; what: string; at: string; subject: string | null }
export interface Snapshot { cases: Case[]; policy: Policy; log: LogEntry[] }

const as = <T>(db: PGlite, role: "authenticated" | "service_role", userId: string, work: (tx: Transaction) => Promise<T>) =>
  db.transaction(async (tx) => {
    // The same two settings Supabase applies to a signed-in request.
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId })]);
    await tx.exec(`set local role ${role}`);
    return work(tx);
  });

export async function setUp(db: PGlite) {
  await db.exec(shim);
  await db.exec(migration);
  await db.exec("insert into public.policy default values");
  for (const s of STAFF) {
    await db.query("insert into auth.users values ($1)", [s.id]);
    await db.query("insert into public.profiles values ($1, $2, $3)", [s.id, s.name, s.role]);
  }
  for (const o of ORDERS) {
    const lines = o.lines.map(([name, cents]) => ({ name, cents }));
    await db.query(
      `insert into public.orders (number, email, customer, lines, paid_cents, tracking, shipped_at, delivered_at)
       values ($1, $2, $3, $4, $5, $6, now() - make_interval(days => $7::int), now() - make_interval(days => $8::int))`,
      [o.number, o.email, o.customer, lines, lines.reduce((sum, l) => sum + l.cents, 0), `1Z${o.number.slice(3)}07`, o.shipped, o.delivered],
    );
  }
  for (const [i, s] of INBOX.entries()) await receive(db, s, (INBOX.length - i) * 14 - 9);
}

/** Stands in for the server, which alone may add emails. */
export const receive = (db: PGlite, { email: e, reading }: Sample, minutesAgo = 0) =>
  as(db, "service_role", "", async (tx) => {
    const { rows } = await tx.query<{ id: number }>(
      "select public.receive_email($1, $2, $3, $4, $5, $6::int, $7::jsonb, now() - make_interval(mins => $8::int)) as id",
      [e.messageId, e.fromEmail, e.fromName, e.subject, e.body, e.photos, reading, minutesAgo],
    );
    return Number(rows[0]!.id);
  });

/** Everything one signed-in person can do. */
export const deskFor = (db: PGlite, userId: string) => {
  const run = <T>(work: (tx: Transaction) => Promise<T>) => as(db, "authenticated", userId, work);
  return {
    load: () => run(async (tx): Promise<Snapshot> => ({
      cases: (await tx.query<Case>(
        `select c.*, to_jsonb(o) as "order",
           coalesce((select sum(r.cents) from public.refunds r where r.case_id = c.id), 0)::int as refunded_cents,
           coalesce((select sum(r.cents) from public.refunds r where r.order_id = c.order_id), 0)::int as order_refunded_cents
         from public.cases c left join public.orders o on o.id = c.order_id order by c.received_at desc, c.id desc`)).rows,
      policy: (await tx.query<Policy>("select * from public.policy")).rows[0]!,
      log: (await tx.query<LogEntry>("select e.*, c.subject from public.events e left join public.cases c on c.id = e.case_id order by e.at desc, e.id desc")).rows,
    })),
    decide: (id: number, reply: string, cents: number) => run((tx) => tx.query("select public.decide_case($1, $2, $3::int)", [id, reply, cents])),
    escalate: (id: number) => run((tx) => tx.query("select public.escalate_case($1)", [id])),
    tryRules: (p: Policy) => run(async (tx) =>
      (await tx.query<{ case_id: number }>("select case_id from public.try_rules($1::int, $2::int, $3::int) where automatic", [p.auto_refund_cents, p.return_days, p.late_days])).rows.map((r) => Number(r.case_id))),
    saveRules: (p: Policy) => run(async (tx) => {
      const { rows } = await tx.query(
        "update public.policy set auto_refund_cents = $1, agent_refund_cents = $2, return_days = $3, late_days = $4 returning id",
        [p.auto_refund_cents, p.agent_refund_cents, p.return_days, p.late_days]);
      if (!rows.length) throw new Error("Only a manager can change the rules.");
    }),
  };
};
export type Desk = ReturnType<typeof deskFor>;
