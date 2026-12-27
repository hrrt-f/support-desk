import type { LogEntry } from "../db/desk.ts";
import { time } from "../lib/words.ts";

export function Log({ log, onOpen }: { log: LogEntry[]; onOpen: (caseId: number) => void }) {
  return (
    <div className="page log">
      <h2>Every decision, and who made it</h2>
      <p className="lead">The database refuses to edit or delete these lines.</p>
      <ol>{log.map((e) => (
        <li key={e.id}>
          <time>{time(e.at)}</time><b>{e.actor}</b>
          <span>{e.what}{e.case_id && <button onClick={() => onOpen(e.case_id!)}>{e.subject}</button>}</span>
        </li>
      ))}</ol>
    </div>
  );
}
