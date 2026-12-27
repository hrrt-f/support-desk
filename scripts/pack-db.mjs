// Copies the browser's Postgres into public/db, compressed, as base64 text:
// a third of the size, and every static host serves it.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const from = new URL("../node_modules/@electric-sql/pglite/dist/", import.meta.url);
const to = new URL("../public/db/", import.meta.url);
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
for (const name of ["pglite.wasm", "initdb.wasm", "pglite.data"]) {
  writeFileSync(new URL(`${name.replace(".", "-")}.txt`, to), gzipSync(readFileSync(new URL(name, from)), { level: 9 }).toString("base64"));
}
