import type { ReactNode } from "react";
import type { Case } from "../db/desk.ts";
import { time } from "../lib/words.ts";
import { Face, Photo } from "./Picture.tsx";

const ABOUT = { request: "Request", order: "Order", item: "Item" };

/** Marks the words the AI based its reading on. Overlapping quotes keep the first. */
function highlight(body: string, quotes: Case["reading"]["quotes"]): ReactNode[] {
  const spots = quotes.map((q) => ({ ...q, at: body.indexOf(q.text) })).filter((q) => q.at >= 0).sort((a, b) => a.at - b.at);
  const parts: ReactNode[] = [];
  let end = 0;
  for (const q of spots) {
    if (q.at < end) continue;
    parts.push(body.slice(end, q.at), <mark key={q.at}>{q.text}</mark>);
    end = q.at + q.text.length;
  }
  return [...parts, body.slice(end)];
}

export function EmailView({ c }: { c: Case }) {
  const { reading } = c;
  return (
    <article className="email">
      <h2>{c.subject}</h2>
      <div className="from"><Face name={c.from_name} /><p><b>{c.from_name}</b><span>{c.from_email}</span></p><time>{time(c.received_at)}</time></div>
      <div className="body">{highlight(c.body, reading.quotes)}</div>
      {c.photos > 0 && <figure><Photo item={reading.item ?? ""} problem={c.body.includes("bent") ? "bend" : "crack"} /><figcaption>{c.photos === 1 ? "1 photo" : `${c.photos} photos`} attached</figcaption></figure>}
      <section className="found">
        <h3>What the AI found, in the customer's words</h3>
        <dl>{(["request", "order", "item"] as const).map((about) => {
          const quotes = reading.quotes.filter((q) => q.about === about);
          return <div key={about}><dt>{ABOUT[about]}</dt><dd>{quotes.length ? quotes.map((q) => <mark key={q.text}>{q.text}</mark>) : "Not in the email"}</dd></div>;
        })}</dl>
      </section>
    </article>
  );
}
