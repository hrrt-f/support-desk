import type { PGlite } from "@electric-sql/pglite";
import { useState } from "react";
import { ATTEMPTS, type Outcome, tryAttempt } from "../db/attempts.ts";

type Row = { careless: Outcome; real: Outcome };

export function Security({ db }: { db: PGlite }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [state, setState] = useState<"ready" | "running" | "done" | "failed">("ready");
  const run = async () => {
    setRows([]);
    setState("running");
    try {
      for (const attempt of ATTEMPTS) {
        const row = { careless: await tryAttempt(db, attempt, "careless"), real: await tryAttempt(db, attempt, "real") };
        setRows((before) => [...before, row]);
      }
      setState("done");
    } catch (error) {
      console.error(error);
      setState("failed");
    }
  };
  const through = (setup: keyof Row) => rows.filter((r) => r[setup].through).length;
  const total = ATTEMPTS.length;

  return (
    <div className="page security">
      <div className="intro">
        <div>
          <h2>Try to break in</h2>
          <p className="lead">Six ways people get into apps that were built in a hurry. Each one runs on the database in your browser, first with a careless setup, then with this app's.</p>
        </div>
        <button className="main" onClick={run} disabled={state === "running"}>{state === "done" ? "Run them again" : "Run the 6 attempts"}</button>
      </div>
      <div className="score" role="status">
        {state === "done" && <><p className="open"><b>{through("careless")} of {total}</b> got through the careless setup</p><p><b>{through("real")} of {total}</b> got through this app's</p></>}
        {state === "failed" && <p className="open">The check stopped early. Reload the page and try again.</p>}
      </div>
      <ol className="attempts">{ATTEMPTS.map((a, i) => {
        const row = rows[i];
        return (
          <li key={a.title}>
            <div className="try">
              <span>{a.who}</span><h3>{a.title}</h3>
              <details><summary>See the SQL</summary><pre tabIndex={0} aria-label="The SQL that ran">{a.sql}</pre>{row && <p>This app's database answered: {row.real.says}</p>}</details>
            </div>
            <Result label="Careless setup" outcome={row?.careless} />
            <Result label="This app" outcome={row?.real} why={a.stoppedBy} />
          </li>
        );
      })}</ol>
      <p className="help">Every attempt is undone right after it runs. The careless setup was written for this page: row level security off and every table open.</p>
    </div>
  );
}

function Result({ label, outcome, why }: { label: string; outcome?: Outcome; why?: string }) {
  return (
    <div className={`outcome${outcome ? (outcome.through ? " open" : " shut") : ""}`}>
      <span>{label}</span>
      <p>{outcome ? <><b>{outcome.through ? "Got in" : "Blocked"}</b> {why && !outcome.through ? why : outcome.says}</> : "Not run yet"}</p>
    </div>
  );
}
