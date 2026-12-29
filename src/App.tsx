import type { PGlite } from "@electric-sql/pglite";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Inbox } from "./components/Inbox.tsx";
import { Log } from "./components/Log.tsx";
import { Rules } from "./components/Rules.tsx";
import { Security } from "./components/Security.tsx";
import { SignIn } from "./components/SignIn.tsx";
import { deskFor, receive, type Snapshot } from "./db/desk.ts";
import { ARRIVALS } from "./demo/sample.ts";
import { STAFF } from "./demo/staff.ts";

let opening: Promise<PGlite> | undefined;
const listeners = new Set<(share: number) => void>();
const PAGES = ["Inbox", "Rules", "Log", "Security"] as const;
/** A link ending in #security opens that page without signing in first. */
const DIRECT = location.hash === "#security";

export function App() {
  const [db, setDb] = useState<PGlite>();
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  const [userId, setUserId] = useState<string | undefined>(DIRECT ? STAFF[0]!.id : undefined);
  const [data, setData] = useState<Snapshot>();
  const [page, setPage] = useState<(typeof PAGES)[number]>(DIRECT ? "Security" : "Inbox");
  const [selected, setSelected] = useState<number | null>(null);
  const [arrived, setArrived] = useState(0);
  const [example, setExample] = useState<string>();
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const top = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    listeners.add(setProgress);
    opening ??= import("./db/browser.ts").then(({ openDatabase }) => openDatabase((share) => listeners.forEach((tell) => tell(share))));
    opening.then(setDb, (error) => { console.error(error); setFailed(true); });
    return () => { listeners.delete(setProgress); };
  }, []);

  const desk = useMemo(() => (db && userId ? deskFor(db, userId) : undefined), [db, userId]);
  const user = STAFF.find((s) => s.id === userId);
  const refresh = useCallback(async () => { if (desk) setData(await desk.load()); }, [desk]);
  useEffect(() => { void refresh(); }, [refresh]);

  // An example picked on the sign-in page opens as soon as its email is loaded.
  useEffect(() => {
    const c = example && data?.cases.find((k) => k.from_name === example);
    if (c) { setSelected(c.id); setExample(undefined); }
  }, [example, data]);

  /** Runs a change, shows the database's own answer if it says no, and reloads either way. */
  const act = async (work: () => Promise<unknown>, done: string) => {
    try {
      await work();
      setMessage({ text: done });
      return true;
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "That didn't work.", bad: true });
      return false;
    } finally {
      await refresh();
    }
  };
  const go = (to: (typeof PAGES)[number]) => { setPage(to); setMessage(null); requestAnimationFrame(() => top.current?.focus()); };

  const receiveNext = async () => {
    const next = ARRIVALS[arrived];
    if (!db || !next || reading) return;
    setReading(true);
    setMessage({ text: `Reading an email from ${next.email.fromName}…` });
    await new Promise((r) => setTimeout(r, 900));
    const id = await receive(db, next);
    setArrived((n) => n + 1);
    const fresh = await desk!.load();
    setData(fresh);
    setSelected(id);
    setMessage({ text: fresh.cases.find((c) => c.id === id)!.status === "automatic" ? `${next.email.fromName}'s email was answered by the rules.` : `${next.email.fromName}'s email is waiting for you.` });
    setReading(false);
  };

  const signIn = useCallback((id: string, open?: string) => { setUserId(id); setExample(open); }, []);

  if (!user) return <SignIn ready={!!db} progress={progress} failed={failed} onSignIn={signIn} onSecurity={() => { setPage("Security"); signIn(STAFF[0]!.id); }} />;
  if (failed) return <p className="opening" role="alert">The demo couldn't load. Check your connection and reload the page.</p>;
  if (!db || !data || !desk) return (
    <div className="opening" role="status">{db ? "Opening the demo…" : <><progress value={progress} max={1} aria-label="Loading the database" />Loading a real Postgres database into your browser…</>}</div>
  );
  return (
    <>
      <header className="top">
        <strong>Pottle &amp; Pan <span>Support</span></strong>
        <nav aria-label="Pages">{PAGES.map((p) => <button key={p} aria-current={p === page ? "page" : undefined} onClick={() => go(p)}>{p}</button>)}</nav>
        <label className="who">Signed in as
          <select id="user" value={user.id} onChange={(e) => { setUserId(e.target.value); setMessage(null); }}>
            {STAFF.map((s) => <option key={s.id} value={s.id}>{s.name}, {s.role}</option>)}
          </select>
        </label>
      </header>
      <main>
        <h1 ref={top} tabIndex={-1} className="hidden">{page}</h1>
        {page === "Inbox" && (
          <Inbox data={data} user={user} selected={selected} onSelect={(id) => { setSelected(id); setMessage(null); }} reading={reading} left={ARRIVALS.length - arrived} onReceive={receiveNext}
            onDecide={(c, reply, cents) => act(() => desk.decide(c.id, reply, cents), reply.trim() ? `Your reply to ${c.from_name} is saved as sent.` : `Closed the email from ${c.from_name} without a reply.`)}
            onEscalate={(c) => act(() => desk.escalate(c.id), "Rafael will see it at the top of the inbox.")} />
        )}
        {page === "Rules" && <Rules key={JSON.stringify(data.policy)} data={data} desk={desk} canEdit={user.role === "manager"} onSave={(p) => act(() => desk.saveRules(p), "Saved. New emails follow these rules.")} />}
        {page === "Security" && <Security db={db} />}
        {page === "Log" && <Log log={data.log} onOpen={(id) => { setSelected(id); go("Inbox"); }} />}
      </main>
      <div className={`toast${message ? " on" : ""}${message?.bad ? " bad" : ""}`} role="status">{message?.text}{message && <button onClick={() => setMessage(null)}>Dismiss</button>}</div>
    </>
  );
}
