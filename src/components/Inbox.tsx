import { useState } from "react";
import type { Case, Snapshot } from "../db/desk.ts";
import type { STAFF } from "../demo/staff.ts";
import { money, outcome, rule, time } from "../lib/words.ts";
import { Decision } from "./Decision.tsx";
import { EmailView } from "./EmailView.tsx";
import { Face } from "./Picture.tsx";
import { Story } from "./Story.tsx";

interface Props {
  data: Snapshot;
  user: (typeof STAFF)[number];
  selected: number | null;
  onSelect: (id: number | null) => void;
  reading: boolean;
  left: number;
  onReceive: () => void;
  onDecide: (c: Case, reply: string, cents: number) => Promise<boolean>;
  onEscalate: (c: Case) => Promise<boolean>;
}

export function Inbox({ data, user, selected, onSelect, reading, left, onReceive, onDecide, onEscalate }: Props) {
  const { cases, policy, log } = data;
  const [search, setSearch] = useState("");
  const words = search.trim().toLowerCase();
  const shown = cases.filter((c) => `${c.from_name} ${c.subject} ${c.order?.number ?? ""} ${c.body}`.toLowerCase().includes(words));
  const waiting = shown.filter((c) => c.status === "waiting").sort((a, b) => Number(b.escalated && user.role === "manager") - Number(a.escalated && user.role === "manager"));
  const groups: [string, Case[]][] = [
    ["Needs a person", waiting],
    ["Answered by the rules", shown.filter((c) => c.status === "automatic")],
    ["Answered by your team", shown.filter((c) => c.status === "approved" || c.status === "closed")],
  ];
  // On a phone nothing is open until it is tapped; on a wide screen the first email is.
  const open = cases.find((c) => c.id === selected) ?? waiting[0] ?? cases[0];
  const automatic = cases.filter((c) => c.status === "automatic").length;

  return (
    <div className={`inbox${selected === null ? "" : " reading"}`}>
      <section className="list" aria-label="Emails">
        <dl className="numbers">
          <div><dt>emails today</dt><dd>{cases.length}</dd></div>
          <div><dt>answered by rules</dt><dd>{automatic}</dd></div>
          <div><dt>refunded</dt><dd>{money(cases.reduce((sum, c) => sum + c.refunded_cents, 0)).replace(".00", "")}</dd></div>
        </dl>
        <button className="receive" disabled={!left || reading} onClick={onReceive}>{reading ? "Reading…" : left ? "Receive a new email" : "No more sample emails"}</button>
        <input id="search" type="search" aria-label="Search emails" placeholder="Search name, order or words" value={search} onChange={(e) => setSearch(e.target.value)} />
        {groups.map(([title, list]) => list.length > 0 && (
          <div key={title} className="group">
            <h2>{title} <span>{list.length}</span></h2>
            <ul>{list.map((c) => (
              <li key={c.id}>
                <button aria-current={c === open ? "true" : undefined} onClick={() => onSelect(c.id)}>
                  <Face name={c.from_name} /><b>{c.from_name}</b><time>{time(c.received_at)}</time>
                  <span className="subject">{c.subject}</span>
                  <span className={`tag ${c.reason === "instructions" && c.status === "waiting" ? "danger" : c.status}`}>{c.status === "waiting" ? (c.escalated ? "Manager asked for" : rule(c)[0]) : outcome(c)}</span>
                </button>
              </li>
            ))}</ul>
          </div>
        ))}
        {!shown.length && <p className="nothing">No email matches “{search}”.</p>}
      </section>
      {open && (
        <div className="case">
          <button className="back" onClick={() => onSelect(null)}>All emails</button>
          <Story c={open} />
          <EmailView key={`e${open.id}`} c={open} />
          <Decision key={`d${open.id}${open.status}`} c={open} policy={policy} user={user} history={log.filter((e) => e.case_id === open.id).reverse()}
            onDecide={async (reply, cents) => { onSelect(open.id); return onDecide(open, reply, cents); }}
            onEscalate={async () => { onSelect(open.id); return onEscalate(open); }} />
        </div>
      )}
    </div>
  );
}
