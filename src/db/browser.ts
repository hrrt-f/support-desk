import { PGlite } from "@electric-sql/pglite";
import { setUp } from "./desk.ts";

const FILES = ["pglite-wasm", "initdb-wasm", "pglite-data"];
const TOTAL = 7_600_000; // size of the three files, for the progress bar

function unpack(base64: string) {
  const text = atob(base64);
  const bytes = Uint8Array.from(text, (c) => c.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

export async function openDatabase(onProgress: (share: number) => void): Promise<PGlite> {
  let received = 0;
  const [wasm, initdb, data] = await Promise.all(FILES.map(async (name) => {
    const response = await fetch(`./db/${name}.txt`);
    if (!response.ok || !response.body) throw new Error(`Couldn't download ${name}`);
    const counted = response.body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      transform(chunk, out) {
        received += chunk.byteLength;
        onProgress(Math.min(received / TOTAL, 1));
        out.enqueue(chunk);
      },
    }));
    return unpack(await new Response(counted).text());
  }));
  const db = await PGlite.create({
    pgliteWasmModule: await WebAssembly.compile(wasm!), initdbWasmModule: await WebAssembly.compile(initdb!), fsBundle: new Blob([data!]),
  });
  await setUp(db);
  return db;
}
