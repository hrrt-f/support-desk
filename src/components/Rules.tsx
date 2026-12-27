import { useEffect, useState } from "react";
import type { Desk, Policy, Snapshot } from "../db/desk.ts";
import { money } from "../lib/words.ts";

const FIELDS: { key: keyof Policy; label: string; help: string; max: number; step: number; show: (n: number) => string }[] = [
  { key: "auto_refund_cents", label: "Refund without asking, up to", help: "Bigger refunds wait for a person.", max: 20000, step: 500, show: money },
  { key: "agent_refund_cents", label: "Agents may refund, up to", help: "Anything above needs a manager.", max: 50000, step: 500, show: money },
  { key: "return_days", label: "Accept returns for", help: "Counted from delivery.", max: 120, step: 1, show: (n) => `${n} days` },
  { key: "late_days", label: "Call a delivery late after", help: "Late orders go to a person.", max: 30, step: 1, show: (n) => `${n} days` },
];

interface Props { data: Snapshot; desk: Desk; canEdit: boolean; onSave: (p: Policy) => Promise<boolean> }

export function Rules({ data, desk, canEdit, onSave }: Props) {
  const [draft, setDraft] = useState(data.policy);
  const [automatic, setAutomatic] = useState<number[]>([]);
  const changed = FIELDS.some((f) => draft[f.key] !== data.policy[f.key]);
  useEffect(() => {
    let current = true;
    void desk.tryRules(draft).then((ids) => { if (current) setAutomatic(ids); });
    return () => { current = false; };
  }, [desk, draft, data]);
  const total = data.cases.length;

  return (
    <div className="page rules">
      <div>
        <h2>You set the rules</h2>
        <p className="lead">The AI reads the email. These limits decide what happens next, and every email is checked against them.</p>
        <form onSubmit={(e) => { e.preventDefault(); void onSave(draft); }}>
          {FIELDS.map((f) => (
            <div className="rule" key={f.key}>
              <label htmlFor={f.key}>{f.label}</label><output htmlFor={f.key}>{f.show(draft[f.key])}</output>
              <input id={f.key} type="range" min={f.key === "late_days" || f.key === "return_days" ? 1 : 0} max={f.max} step={f.step} value={draft[f.key]} aria-valuetext={f.show(draft[f.key])} disabled={!canEdit}
                onChange={(e) => setDraft({ ...draft, [f.key]: Number(e.target.value) })} />
              <p>{f.help}</p>
            </div>
          ))}
          {canEdit ? (
            <div className="buttons">
              <button className="main" disabled={!changed}>Save rules</button>
              <button type="button" className="quiet" disabled={!changed} onClick={() => setDraft(data.policy)}>Undo changes</button>
            </div>
          ) : <p className="problem">Only a manager can change these. Switch to Rafael at the top to try it.</p>}
        </form>
      </div>
      <section className="trial" aria-live="polite">
        <p><b>{automatic.length} of {total}</b> emails from today would be answered without a person.</p>
        <ul>{data.cases.map((c) => (
          <li key={c.id} className={automatic.includes(c.id) ? "yes" : ""}><span>{c.from_name}</span><span>{c.subject}</span><b>{automatic.includes(c.id) ? "Rules" : "Person"}</b></li>
        ))}</ul>
        <p className="help">Trying a rule changes nothing. Saved rules apply to new emails only.</p>
      </section>
    </div>
  );
}
