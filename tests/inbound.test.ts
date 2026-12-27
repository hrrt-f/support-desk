import { expect, it, vi } from "vitest";
import { ARRIVALS } from "../src/demo/sample.ts";
import { inboundHandler } from "../src/lib/inbound.ts";
import type { Reading } from "../src/lib/reading.ts";

const { email, reading } = ARRIVALS[0]!;
const post = (body: unknown, secret = "s") => new Request("http://x/", { method: "POST", headers: { "x-webhook-secret": secret }, body: typeof body === "string" ? body : JSON.stringify(body) });
const make = (read: () => Promise<unknown>) => {
  const store = vi.fn(async (_: unknown, _r: Reading) => 7);
  return { store, handle: inboundHandler({ secret: "s", read, store }) };
};

it("stores a checked reading", async () => {
  const { store, handle } = make(async () => reading);
  expect(await (await handle(post(email))).json()).toEqual({ case: 7 });
  expect(store).toHaveBeenCalledWith(email, reading);
});
it("refuses a wrong or missing secret, and bad mail", async () => {
  const { store, handle } = make(async () => reading);
  expect((await handle(post(email, "wrong"))).status).toBe(401);
  expect((await inboundHandler({ secret: "", read: async () => reading, store })(post(email, ""))).status).toBe(401);
  expect((await handle(post("not json"))).status).toBe(400);
  expect((await handle(post({ ...email, fromEmail: "nope" }))).status).toBe(400);
  expect(store).not.toHaveBeenCalled();
});
it("drops what the email doesn't say and marks the reading unsure", async () => {
  const { store, handle } = make(async () => ({ ...reading, order_number: "PP-99999", quotes: [{ about: "request", text: "refund me $900" }] }));
  await handle(post(email));
  expect(store.mock.calls[0]![1]).toMatchObject({ order_number: null, quotes: [], sure: false });
});
it("still delivers the email when the AI fails or answers nonsense", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  for (const read of [async () => { throw new Error("down"); }, async () => ({ refund: true }), async () => null]) {
    const { store, handle } = make(read);
    expect((await handle(post(email))).status).toBe(200);
    expect(store.mock.calls[0]![1]).toMatchObject({ intents: ["other"], sure: false });
  }
});
