# AI support desk

A support inbox for an online shop. An AI reads each customer email, the shop's rules answer the simple ones, and a person approves the rest.

[Live demo](https://hrrt-f.github.io/support-desk/)

- **The AI only reads.** It returns what the customer wants, the order number and the words that prove it. Anything the email doesn't back up is dropped.
- **Rules decide, in the database.** Refund limits, return window and late deliveries are checked in one Postgres function, so no screen or model can go around them.
- **People keep control.** Agents have a refund limit, managers don't. Every decision goes to a log that can't be edited.

## Try to break in

[Open the security check](https://hrrt-f.github.io/support-desk/#security). It runs six real attacks in your browser: a visitor downloading customers, an agent promoting herself, a refund sent around the screen, and so on. Each runs twice, against a careless setup (`src/demo/careless.sql`) and against this app's migration, and is rolled back. The careless setup was written for the comparison.

`scripts/supabase-check.mjs` repeats the six over HTTP against a local Supabase, with accounts made by Supabase Auth. The app's screens still use the database in the browser.

## Try it

```bash
npm install
npm run dev
npm test
```

The demo runs a real Postgres (PGlite) in the browser with the same migration that runs on Supabase. The AI readings of the sample emails were written by hand. Nothing is sent, and a reload starts over. The shop and its customers are fictional.

## Going live

1. Create a Supabase project, run `supabase/migrations`, then add one `policy` row, your staff in `profiles` and your orders.
2. Set the secrets `OPENAI_API_KEY`, `OPENAI_MODEL` and `INBOUND_SECRET`, then deploy `supabase/functions/inbound-email`.
3. Point your mail provider's inbound webhook at that function.
4. Still to connect: Supabase Auth in place of the demo sign-in, sending the replies, and the refund call to your payment provider.

## Tests

`npm test` covers the rules, who may do what, duplicate emails, and what happens when the AI fails. `scripts/ui-check.mjs` drives the built page in Chromium on three screen sizes and checks accessibility. GitHub Actions runs the tests, the build and the Supabase check on every push.
