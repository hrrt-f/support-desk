// Takes the portfolio images from the built page. Usage: like ui-check.mjs.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const out = process.argv[2] ?? "images";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({ viewport: { width: 1320, height: 990 }, deviceScaleFactor: 2, timezoneId: "America/New_York" });
await page.goto(process.env.URL ?? "http://localhost:4181/");
await page.getByRole("button", { name: /Rafael Manager/ }).click();
await page.locator(".inbox").waitFor();
const shot = async (name) => { await page.mouse.move(600, 890); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/${name}.png` }); };
const pick = (name) => page.locator(".list li button", { hasText: name }).first().click();
await pick("Marcus Lee");
await shot("support-desk-1-cover");
await pick("Refund Desk");
await shot("support-desk-2");
await page.getByRole("button", { name: "Rules", exact: true }).click();
await page.locator("#auto_refund_cents").fill("15000");
await shot("support-desk-3");
await page.setViewportSize({ width: 1440, height: 1080 });
await page.getByRole("button", { name: "Security", exact: true }).click();
await page.getByRole("button", { name: "Run the 6 attempts" }).click();
await page.getByRole("button", { name: "Run them again" }).waitFor();
await shot("security-check-1-cover");
await page.locator("summary").first().click();
await page.locator("summary").nth(2).click();
await shot("security-check-2");
await browser.close();
