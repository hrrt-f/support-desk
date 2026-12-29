// Drives the built page in Chromium. Usage: npx vite preview --port 4181, then node scripts/ui-check.mjs [screenshot dir]
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";

const out = process.argv[2] ?? "screenshots";
mkdirSync(out, { recursive: true });
const url = process.env.URL ?? "http://localhost:4181/";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const problems = [];
const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
async function open(options = {}, hash = "") {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1080 }, ...options });
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  await page.goto(url + hash);
  return page;
}
async function accessible(page, name) {
  await page.evaluate(axe);
  const { violations } = await page.evaluate(() => window.axe.run());
  for (const v of violations) problems.push(`${name}: ${v.id} on ${v.nodes.slice(0, 3).map((n) => n.target).join(", ")}`);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 0) problems.push(`${name}: ${wide}px too wide`);
}
const shot = (page, name) => page.waitForTimeout(250).then(() => page.screenshot({ path: `${out}/${name}.png` }));
const enter = async (page, who) => { await page.getByRole("button", { name: new RegExp(`${who} (Agent|Manager)`) }).click(); await page.locator(".inbox").waitFor(); };
const verdict = (page) => page.locator(".decision > h2").innerText();
const pick = (page, name) => page.locator(".list li button", { hasText: name }).first().click();
const toast = (page) => page.locator(".toast");

async function desktop() {
  const page = await open({ deviceScaleFactor: 2 });
  await accessible(page, "sign in");
  const started = Date.now();
  await page.getByText("No password needed").waitFor();
  console.log(`database ready ${Date.now() - started} ms after the page`);
  await shot(page, "signin");
  await enter(page, "Nina");
  await pick(page, "Marcus Lee");
  assert.equal(await verdict(page), "Refund $129.00?");
  await page.getByText("This one needs a manager.").waitFor();
  await accessible(page, "inbox");
  await shot(page, "inbox-over-limit");
  await page.locator("#amount").fill("90.00");
  assert.match(await page.locator("#reply").inputValue(), /refunded \$90\.00/);
  await page.getByRole("button", { name: "Refund $90.00 and send" }).waitFor();
  await page.locator("#amount").fill("999");
  await page.getByText("Enter an amount up to $129.00.").waitFor();
  await page.locator("#amount").fill("129.00");
  await page.locator("#refund").uncheck();
  assert.equal(await page.locator("#reply").inputValue(), "", "no refund, no promise of one");
  await page.locator("#refund").check();
  assert.match(await page.locator("#reply").inputValue(), /refunded \$129\.00/);
  await page.getByRole("button", { name: "Ask Rafael to decide" }).click();
  await page.getByRole("button", { name: "Waiting for Rafael" }).waitFor();
  await page.locator("#user").selectOption({ label: "Rafael, manager" });
  await page.getByRole("button", { name: "Refund $129.00 and send" }).click();
  await page.getByRole("heading", { name: "Refunded $129.00" }).waitFor();
  await page.locator(".receive").click();
  await page.getByRole("heading", { name: "Refunded $32.00" }).waitFor();
  assert.match(await toast(page).innerText(), /answered by the rules/);
  await accessible(page, "answered");
  await shot(page, "answered");
  await pick(page, "Refund Desk");
  assert.equal(await verdict(page), "Close this scam?");
  await shot(page, "suspicious");
  await page.getByRole("button", { name: "Close without a reply" }).click();
  await page.getByRole("heading", { name: "Closed, no reply" }).waitFor();
  for (let i = 0; i < 3; i++) { await page.locator(".receive:enabled").click(); await page.locator(".receive", { hasText: /new email|No more/ }).waitFor(); }
  await page.getByText("No more sample emails").waitFor();
  await page.locator("#search").fill("PP-48213");
  assert.equal(await page.locator(".list li").count(), 2);
  await page.getByRole("button", { name: "Rules", exact: true }).click();
  const count = () => page.locator(".trial .yes").count();
  const before = await count();
  await page.locator("#auto_refund_cents").fill("15000");
  await page.waitForFunction((n) => document.querySelectorAll(".trial .yes").length > n, before);
  await accessible(page, "rules");
  await shot(page, "rules");
  await page.getByRole("button", { name: "Save rules" }).click();
  await page.getByText("Saved. New emails follow these rules.").waitFor();
  await page.getByRole("button", { name: "Log", exact: true }).click();
  await page.getByText(/Changed the rules/).waitFor();
  await accessible(page, "log");
  await shot(page, "log");
  await page.locator("#user").selectOption({ label: "Nina, agent" });
  await page.getByRole("button", { name: "Rules", exact: true }).click();
  assert.ok(await page.locator("#auto_refund_cents").isDisabled());
}
async function security(name, viewport, direct) {
  const page = await open({ viewport, deviceScaleFactor: 2 }, direct ? "#security" : "");
  if (!direct) await page.getByRole("button", { name: /Or try to break in/ }).click();
  await page.getByRole("button", { name: "Run the 6 attempts" }).click();
  await page.getByRole("button", { name: "Run them again" }).waitFor();
  assert.match(await page.locator(".score").innerText(), /6 of 6[^]*0 of 6/);
  await page.locator("summary").nth(3).click();
  await accessible(page, `${name} security`);
  await page.screenshot({ path: `${out}/${name}-security.png`, fullPage: true });
  await page.getByRole("button", { name: "Log", exact: true }).click();
  assert.ok(await page.locator(".log li").count() > 20, "the attempts left the log alone");
}
async function examples() {
  for (const [title, heading] of [["A cracked mug", "Refunded $24.00"], ["A kettle return", "Refund $129.00?"], ["A fake order", "Close this scam?"]]) {
    const page = await open();
    await page.getByRole("button", { name: new RegExp(title) }).click();
    await page.getByRole("heading", { name: heading }).waitFor();
    if (title === "A cracked mug") await shot(page, "mug");
    await page.close();
  }
}
async function narrow(name, viewport) {
  const page = await open({ viewport, deviceScaleFactor: 2, hasTouch: true });
  await accessible(page, `${name} sign in`);
  await shot(page, `${name}-signin`);
  await enter(page, "Nina");
  await accessible(page, `${name} list`);
  await shot(page, `${name}-list`);
  await pick(page, "Sofia Ramos");
  await page.getByText("Emails with more than one request go to a person.").waitFor();
  await accessible(page, `${name} email`);
  await page.screenshot({ path: `${out}/${name}-email.png`, fullPage: true });
  await page.getByRole("button", { name: "Rules", exact: true }).click();
  await accessible(page, `${name} rules`);
  await page.screenshot({ path: `${out}/${name}-rules.png`, fullPage: true });
}
await Promise.all([security("desktop", { width: 1320, height: 990 }, true), security("phone", { width: 375, height: 760 }), desktop(), examples(), narrow("phone", { width: 375, height: 760 }), narrow("tablet", { width: 820, height: 1100 })]);
await browser.close();
assert.deepEqual(problems, []);
console.log("ok");
