import { useState } from "react";
import type { Case, LogEntry, Policy } from "../db/desk.ts";
import type { STAFF } from "../demo/staff.ts";
import { date, money, outcome, question, time } from "../lib/words.ts";
import { Product } from "./Picture.tsx";

interface Props {
  c: Case;
  policy: Policy;
  user: (typeof STAFF)[number];
  history: LogEntry[];
  onDecide: (reply: string, cents: number) => Promise<boolean>;
  onEscalate: () => Promise<boolean>;
}

export function Decision({ c, policy, user, history, onDecide, onEscalate }: Props) {
  const { order } = c;
  const left = order ? order.paid_cents - c.order_refunded_cents : 0;
  const [refund, setRefund] = useState(c.suggested_cents > 0);
  const [amount, setAmount] = useState(((c.suggested_cents || 0) / 100).toFixed(2));
  const [reply, setReply] = useState(c.suggested_reply);
  const [busy, setBusy] = useState(false);
  const cents = refund ? Math.round(Number(amount) * 100) : 0;
  const badAmount = refund && (!(cents > 0) || cents > left);
  const overLimit = user.role === "agent" && cents > policy.agent_refund_cents;
  const waiting = c.status === "waiting";
  const run = async (work: Promise<boolean>) => { setBusy(true); await work; setBusy(false); };

  // The suggested reply names the amount, so it follows the amount until someone rewrites that part.
  const changeAmount = (next: string) => {
    const to = Math.round(Number(next) * 100);
    if (cents > 0 && to > 0) setReply((text) => text.replace(money(cents), money(to)));
    setAmount(next);
  };

  // Without the refund, the suggested reply would promise money nobody sent.
  const toggleRefund = (on: boolean) => {
    const suggestion = c.suggested_reply.replace(money(c.suggested_cents), money(Math.round(Number(amount) * 100)));
    if (!on && reply === suggestion) setReply("");
    if (on && !reply.trim()) setReply(suggestion);
    setRefund(on);
  };

  return (
    <section className="decision" aria-label="Decision">
      <h2>{waiting ? question(c) : outcome(c)}</h2>
      {!waiting && <p className="by">{c.status === "automatic" ? "Answered by the rules" : `Decided by ${history.at(-1)?.actor}`}</p>}

      {order && c.reason !== "instructions" && (
        <div className="order">
          <ul>{order.lines.map((l) => <li key={l.name}><Product item={l.name} /><span>{l.name}</span><b>{money(l.cents)}</b></li>)}</ul>
          <p>Order {order.number}. {order.delivered_at ? `Delivered ${date(order.delivered_at)}` : order.shipped_at ? `Shipped ${date(order.shipped_at)}, not delivered yet` : "Not shipped yet"}{c.order_refunded_cents > 0 && `. Refunded so far: ${money(c.order_refunded_cents)}`}</p>
        </div>
      )}

      {waiting ? (
        <form onSubmit={(e) => { e.preventDefault(); if (!overLimit) void run(onDecide(reply, cents)); }}>
          {order && left > 0 && c.reason !== "instructions" && (
            <div className="refund">
              <label className="check"><input id="refund" type="checkbox" checked={refund} onChange={(e) => toggleRefund(e.target.checked)} /> Refund</label>
              {refund && <label className="amount">$<input id="amount" inputMode="decimal" aria-label="Refund amount in dollars" aria-invalid={badAmount} value={amount} onChange={(e) => changeAmount(e.target.value)} /></label>}
              {badAmount && <p className="problem" role="alert">Enter an amount up to {money(left)}.</p>}
            </div>
          )}
          <label htmlFor="reply">Reply to {c.from_name}</label>
          <textarea id="reply" rows={reply ? 10 : 5} value={reply} placeholder="No suggestion for this one. Write a reply, or close it." onChange={(e) => setReply(e.target.value)} />
          {!cents && !refund && /refunded \$/i.test(reply) && <p className="problem">This reply says money was refunded, but no refund is selected.</p>}
          {overLimit && <p className="problem">{user.name} can refund up to {money(policy.agent_refund_cents)}. {c.escalated ? "Rafael was asked to decide." : "This one needs a manager."}</p>}
          <div className="buttons">
            {overLimit
              ? <button type="button" className="main" disabled={busy || c.escalated} onClick={() => run(onEscalate())}>{c.escalated ? "Waiting for Rafael" : "Ask Rafael to decide"}</button>
              : <button className="main" disabled={busy || badAmount || !reply.trim()}>{cents > 0 && !badAmount ? `Refund ${money(cents)} and send` : "Send reply"}</button>}
            <button type="button" className="quiet" disabled={busy} onClick={() => run(onDecide("", 0))}>Close without a reply</button>
          </div>
        </form>
      ) : c.sent_reply && (
        <div className="sent"><h3>Reply</h3><p>{c.sent_reply}</p></div>
      )}

      <div className="history">
        <h3>History</h3>
        <ol>{history.map((e) => <li key={e.id}><time>{time(e.at)}</time><span><b>{e.actor}</b> {e.what[0]!.toLowerCase() + e.what.slice(1)}</span></li>)}</ol>
      </div>
    </section>
  );
}
