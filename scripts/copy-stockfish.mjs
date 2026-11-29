import { mkdir, readdir, copyFile } from "node:fs/promises";
import path from "node:path";

const source = path.resolve("node_modules/stockfish/src");
const destination = path.resolve("public/stockfish");
await mkdir(destination, { recursive: true });
const files = await readdir(source);
const matches = files.filter((name) => name.startsWith("stockfish-nnue-16-single."));
if (!matches.some((name) => name.endsWith(".js"))) {
  throw new Error(`Stockfish JS build not found in ${source}. Check that stockfish@16.0.0 installed correctly.`);
}
for (const name of matches) await copyFile(path.join(source, name), path.join(destination, name));
console.log(`Copied ${matches.length} Stockfish files to public/stockfish`);
