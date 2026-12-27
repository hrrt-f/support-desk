import type { Case } from "../db/desk.ts";
import { outcome, rule } from "../lib/words.ts";

/** One email from start to finish: what it asks, the rule that applies, and where it stands. */
export function Story({ c }: { c: Case }) {
  const waiting = c.status === "waiting";
  return (
    <ol className={`story ${c.reason === "instructions" ? "danger" : c.status}`}>
      <li><span>AI reads</span><p>{c.reading.summary}</p></li>
      <li><span>Rules decide</span><p>{rule(c)[1]}</p></li>
      <li className="end"><span>{waiting ? "Now" : "Result"}</span><p>{waiting ? "A person decides. Nothing was sent." : c.status === "automatic" ? `${outcome(c)}. Nobody had to step in.` : outcome(c)}</p></li>
    </ol>
  );
}
