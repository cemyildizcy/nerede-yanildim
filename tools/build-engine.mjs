// Puts the engine into public/engine: Pyodide from npm, SymPy and mpmath (pinned by hash), and our checker.
// Python files are compiled here, with the same Pyodide that runs them, so the browser doesn't have to.
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pack } from "./pack.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "node_modules", "pyodide");
const out = path.join(root, "public", "engine");
const cache = path.join(root, ".cache", "engine");
const { version } = JSON.parse(await readFile(path.join(src, "package.json"), "utf8"));
const lock = JSON.parse(await readFile(path.join(src, "pyodide-lock.json"), "utf8"));

await mkdir(cache, { recursive: true });
const wheels = [];
for (const name of ["mpmath", "sympy"]) {
  const { file_name, sha256 } = lock.packages[name];
  const file = path.join(cache, file_name);
  const good = async () => existsSync(file) && createHash("sha256").update(await readFile(file)).digest("hex") === sha256;
  if (!(await good())) {
    const r = await fetch(`https://cdn.jsdelivr.net/pyodide/v${version}/full/${file_name}`);
    if (!r.ok) throw new Error(`${file_name}: HTTP ${r.status}`);
    await writeFile(file, Buffer.from(await r.arrayBuffer()));
    if (!(await good())) { await rm(file); throw new Error(`${file_name}: wrong checksum`); }
  }
  wheels.push(file);
}

const checkerDir = path.join(root, "engine", "checker");
const checker = {};
for (const f of (await readdir(checkerDir)).filter((f) => f.endsWith(".py")).sort()) checker[f] = await readFile(path.join(checkerDir, f), "utf8");

// Everything that decides the content of the archive
const stamp = createHash("sha256").update(version).update(await readFile(fileURLToPath(import.meta.url))).update(await readFile(path.join(root, "tools", "pack.mjs"))).update(JSON.stringify(checker)).digest("hex").slice(0, 16);
const manifest = path.join(out, "manifest.json");
if (existsSync(manifest) && JSON.parse(await readFile(manifest, "utf8")).stamp === stamp) {
  console.log(`engine ${stamp} is up to date`);
  process.exit(0);
}
await rm(out, { recursive: true, force: true });
// the folder name changes with the content, so browsers may keep the files for good
const dir = path.join(out, stamp);
await mkdir(dir, { recursive: true });

const { loadPyodide } = await import("pyodide");
const py = await loadPyodide();
const bytes = {};
for (const w of wheels) bytes[path.basename(w)] = new Uint8Array(await readFile(w));
const { lib, notices } = pack(py, bytes, checker);
await writeFile(path.join(dir, "lib.zip"), lib);
// licences of what is in the archive have to travel with it
await writeFile(path.join(root, "public", "engine-licences.txt"), notices);
for (const f of ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip"]) await cp(path.join(src, f), path.join(dir, f));
await writeFile(path.join(dir, "pyodide-lock.json"), JSON.stringify({ info: lock.info, packages: {} }));
await writeFile(manifest, JSON.stringify({ stamp, pyodide: version, python: lock.info.python, sympy: lock.packages.sympy.version, mpmath: lock.packages.mpmath.version }));
let total = 0;
for (const f of await readdir(dir)) total += (await stat(path.join(dir, f))).size;
console.log(`engine ${stamp}: lib.zip ${(lib.length / 1e6).toFixed(1)} MB, everything ${(total / 1e6).toFixed(1)} MB before compression`);
process.exit(0);
