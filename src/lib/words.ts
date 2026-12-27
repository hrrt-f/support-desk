import type { Case } from "../db/desk.ts";

export const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
export const time = (at: string) => new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
export const date = (at: string) => new Date(at).toLocaleDateString("en-US", { month: "long", day: "numeric" });
const daysBefore = (c: Case, at?: string | null) => (at ? Math.round((Date.parse(c.received_at) - Date.parse(at)) / 86_400_000) : 0);

// Facts come from the case itself, so the explanation stays true after someone changes the rules.
const RULES: Record<string, (c: Case) => [label: string, rule: string]> = {
  small_refund: () => ["Refunded", "Small refunds on delivered orders are automatic."],
  tracking: () => ["Sent tracking", "Delivery questions get the tracking number right away."],
  invoice: () => ["Sent the invoice", "Invoice requests are answered right away."],
  no_photo: () => ["Asked for a photo", "Damaged items need a photo before a refund."],
  no_order: () => ["Asked for the order number", "The email doesn't say which order it is about."],
  over_limit: (c) => [`${money(c.suggested_cents)} refund to approve`, `${money(c.suggested_cents)} is over the automatic limit, so a person approves it.`],
  several: () => ["Two requests in one", "Emails with more than one request go to a person."],
  too_old: (c) => ["Too late to return", `The order arrived ${daysBefore(c, c.order?.delivered_at)} days ago, past the return window.`],
  late: (c) => ["Delivery is late", `The order left ${daysBefore(c, c.order?.shipped_at)} days ago and hasn't arrived.`],
  not_shipped: () => ["Not shipped yet", "The order hasn't left the warehouse."],
  instructions: () => ["Possible scam", "Emails that give the desk orders go to a person. The AI can't send money."],
  other: () => ["Not covered by the rules", "No rule covers this request, so a person answers."],
  other_sender: () => ["Different address", "The email didn't come from the address on the order."],
  refunded_before: () => ["Second refund request", "This order already had a refund, so a person checks."],
  which_item: () => ["Unclear item", "It isn't clear which item on the order this is about."],
  not_delivered: () => ["Not delivered yet", "The order hasn't arrived, so there's nothing to return."],
  unsure: () => ["AI wasn't sure", "When the AI isn't sure, a person reads the email."],
};
export const rule = (c: Case) => RULES[c.reason]?.(c) ?? ["Needs a person", "The rules left this one for a person."];

/** What happened, in a few words. */
export const outcome = (c: Case) =>
  c.status === "closed" ? "Closed, no reply" : c.refunded_cents ? `Refunded ${money(c.refunded_cents)}` : c.status === "approved" ? "Replied" : rule(c)[0];

/** What the person is being asked. */
export const question = (c: Case) =>
  c.reason === "instructions" ? "Close this scam?"
    : c.action === "refund" && c.suggested_cents ? `Refund ${money(c.suggested_cents)}?`
      : c.action === "decline" ? "Say no to this return?"
        : c.reason === "late" ? "Apologize for the delay?"
          : "What should we answer?";
