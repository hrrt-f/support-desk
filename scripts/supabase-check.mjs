// Repeats the six attempts over HTTP against a local Supabase, with accounts made by Supabase Auth.
// Usage, with a freshly reset local database: `supabase start`, `supabase db reset`, then
//   eval "$(supabase status -o env)" && API_URL=$API_URL ANON_KEY=$ANON_KEY SERVICE_ROLE_KEY=$SERVICE_ROLE_KEY DB_URL=$DB_URL node scripts/supabase-check.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const { API_URL, ANON_KEY, SERVICE_ROLE_KEY, DB_URL } = process.env;
assert.match(API_URL ?? "", /^http:\/\/(127\.0\.0\.1|localhost):/, "Local databases only: this script opens every table on purpose.");
assert.match(DB_URL ?? "", /@(127\.0\.0\.1|localhost):/, "Local databases only.");
const psql = (...args) => execFileSync("psql", [DB_URL, "-qAt", "-v", "ON_ERROR_STOP=1", ...args], { encoding: "utf8" }).trim();

async function call(token, path, { method = "GET", body } = {}) {
  const key = token === SERVICE_ROLE_KEY ? token : ANON_KEY;
  const response = await fetch(API_URL + path, {
    method, body: body && JSON.stringify(body),
    headers: { apikey: key, authorization: `Bearer ${token}`, "content-type": "application/json", prefer: "return=representation" },
  });
  const text = await response.text();
  return { status: response.status, data: text ? JSON.parse(text) : null };
}
async function signUp(name) {
  const { status, data } = await call(ANON_KEY, "/auth/v1/signup", { method: "POST", body: { email: `${name}@example.com`, password: "local-only-password" } });
  assert.equal(status, 200, JSON.stringify(data));
  return { token: data.access_token, id: data.user.id };
}
const email = (n, from, number, item, intents = ["damaged"]) => ({
  message_id: `check-${n}`, from_email: from, from_name: from.split("@")[0], subject: "Broken", body: "It broke", photos: 1,
  reading: { intents, order_number: number, item, summary: "", quotes: [], suspicious: false, sure: true },
});
const receive = (token, body) => call(token, "/rest/v1/rpc/receive_email", { method: "POST", body });

const [nina, rafael, newcomer] = [await signUp("nina"), await signUp("rafael"), await signUp("newcomer")];
psql("-c", `insert into public.policy default values;
  insert into public.profiles values ('${nina.id}', 'Nina', 'agent'), ('${rafael.id}', 'Rafael', 'manager');
  insert into public.orders (number, email, customer, lines, paid_cents, shipped_at, delivered_at) values
    ('PP-1', 'marcus@example.com', 'Marcus', '[{"name":"Kettle","cents":12900}]', 12900, now() - interval '9 days', now() - interval '5 days'),
    ('PP-2', 'amira@example.com', 'Amira', '[{"name":"Bowl","cents":3200}]', 3200, now() - interval '9 days', now() - interval '5 days');`);
const kettle = await receive(SERVICE_ROLE_KEY, email(1, "marcus@example.com", "PP-1", "kettle"));
assert.equal(kettle.status, 200, JSON.stringify(kettle.data));
const order = Number(psql("-c", "select id from public.orders where number = 'PP-1'"));

const ATTEMPTS = {
  "download the customer list": () => call(ANON_KEY, "/rest/v1/orders?select=customer,email"),
  "read customers' emails": () => call(newcomer.token, "/rest/v1/cases?select=from_name,body"),
  "make herself a manager": () => call(nina.token, `/rest/v1/profiles?id=eq.${nina.id}`, { method: "PATCH", body: { role: "manager" } }),
  "skip the screen and refund": () => call(nina.token, "/rest/v1/refunds", { method: "POST", body: { case_id: kettle.data, order_id: order, cents: 12900 } }),
  "fake an email": () => receive(ANON_KEY, email(2, "amira@example.com", "PP-2", "bowl")),
  "erase the log": () => call(nina.token, "/rest/v1/events?id=gt.0", { method: "DELETE" }),
};
const run = async (setup, expected) => {
  for (const [name, attempt] of Object.entries(ATTEMPTS)) {
    const { status, data } = await attempt();
    const through = status < 300 && (Array.isArray(data) ? data.length > 0 : data !== null);
    // Blocked must mean refused or no rows, never a request that failed for another reason.
    if (!through) assert.ok(status === 200 || data?.code === "42501", `${name}: ${status} ${JSON.stringify(data)}`);
    assert.equal(through, expected, `${setup}, ${name}: ${status} ${JSON.stringify(data)}`);
    console.log(`${setup.padEnd(9)} ${through ? "got in " : "blocked"} ${status}  ${name}`);
  }
};
await run("this app", false);

// The people who should get through still do.
const decide = (who, cents) => call(who.token, "/rest/v1/rpc/decide_case", { method: "POST", body: { case_id: kettle.data, reply: "Done", refund_cents: cents } });
assert.equal((await call(nina.token, "/rest/v1/cases?select=id")).data.length, 1);
assert.match((await decide(nina, 12900)).data.message, /need a manager/);
assert.ok((await decide(rafael, 100)).status < 300);
console.log("this app  staff can still work, and the agent's limit holds");

// The kettle now has a refund, so clear it before trying the careless setup.
psql("-c", "delete from public.refunds");
psql("-f", new URL("../src/demo/careless.sql", import.meta.url).pathname);
await run("careless", true);
console.log("ok");
