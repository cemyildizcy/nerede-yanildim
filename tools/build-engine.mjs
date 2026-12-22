// Puts the engine into public/engine: Pyodide from npm, SymPy and mpmath (pinned by hash), and our checker.
// Python files are compiled here, with the same Pyodide that runs them, so the browser doesn't have to.
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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
const stamp = createHash("sha256").update(version).update(await readFile(fileURLToPath(import.meta.url))).update(JSON.stringify(checker)).digest("hex").slice(0, 16);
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
const py = await loadPyodide({ env: { REPORT: process.env.REPORT ?? "" } });
const FS = py.FS;
FS.mkdirTree("/build/lib/checker");
for (const w of wheels) FS.writeFile("/build/" + path.basename(w), new Uint8Array(await readFile(w)));
for (const [f, text] of Object.entries(checker)) FS.writeFile("/build/lib/checker/" + f, text);
const size = py.runPython(`
import compileall, os, pathlib, shutil, sys, zipfile
lib = pathlib.Path("/build/lib")
for w in pathlib.Path("/build").glob("*.whl"):
    zipfile.ZipFile(w).extractall(lib)
# Never needed here. sympy.parsing holds parse_expr, which evaluates text: it is not even shipped.
for d in ["sympy/parsing", "sympy/testing", "sympy/benchmarks"]:
    shutil.rmtree(lib / d, ignore_errors=True)
# solve() only asks whether something is a physical unit. It never is here.
shutil.rmtree(lib / "sympy/physics")
(lib / "sympy/physics/units").mkdir(parents=True)
(lib / "sympy/physics/__init__.py").write_text("")
(lib / "sympy/physics/units/__init__.py").write_text("class Unit:\\n    pass\\n\\nclass Quantity:\\n    pass\\n")
for d in list(lib.rglob("tests")) + list(lib.rglob("benchmarks")) + list(lib.glob("*.data")) + list(lib.glob("isympy.py")):
    shutil.rmtree(d, ignore_errors=True) if d.is_dir() else d.unlink()
(lib / "sympy/parsing").mkdir()
for name in ["__init__", "sympy_parser"]:
    (lib / "sympy/parsing" / (name + ".py")).write_text(
        "def parse_expr(*a, **k):\\n    raise ValueError('text is never evaluated')\\n"
        "class TokenError(Exception):\\n    pass\\n"
        "standard_transformations = ()\\nconvert_xor = rationalize = auto_symbol = None\\n")
compileall.compile_dir(str(lib), quiet=2, legacy=True, optimize=2, workers=1)
with zipfile.ZipFile("/build/lib.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for f in sorted(lib.rglob("*")):
        if f.suffix == ".pyc" and "__pycache__" not in f.parts:
            i = zipfile.ZipInfo(str(f.relative_to(lib)), (2026, 1, 1, 0, 0, 0))
            z.writestr(i, f.read_bytes(), zipfile.ZIP_DEFLATED, 9)
sys.path.insert(0, "/build/lib.zip")
import checker, sympy
notices = []
for w in sorted(pathlib.Path("/build").glob("*.whl")):
    z = zipfile.ZipFile(w)
    for n in sorted(z.namelist()):
        if "dist-info" in n and "LICENSE" in n.upper():
            notices.append(f"==== {w.name.split('-')[0]}\\n\\n" + z.read(n).decode("utf-8", "replace"))
pathlib.Path("/build/notices.txt").write_text("\\n\\n".join(notices))
if os.environ.get("REPORT"):
    used = {m.__file__ for m in list(sys.modules.values()) if getattr(m, "__file__", None)}
    import collections
    a, b = collections.Counter(), collections.Counter()
    for f in lib.rglob("*.pyc"):
        k = "/".join(f.relative_to(lib).parts[:2])
        a[k] += f.stat().st_size
        if "/build/lib.zip/" + str(f.relative_to(lib)) in used:
            b[k] += f.stat().st_size
    for k, v in a.most_common(45):
        print(k, v // 1000, "loaded", b[k] // 1000)
os.path.getsize("/build/lib.zip")
`);
await writeFile(path.join(dir, "lib.zip"), FS.readFile("/build/lib.zip"));
// licences of what is in the archive have to travel with it
await writeFile(path.join(root, "public", "engine-licences.txt"), Buffer.from(FS.readFile("/build/notices.txt")));
for (const f of ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip"]) await cp(path.join(src, f), path.join(dir, f));
await writeFile(path.join(dir, "pyodide-lock.json"), JSON.stringify({ info: lock.info, packages: {} }));
await writeFile(manifest, JSON.stringify({ stamp, pyodide: version, python: lock.info.python, sympy: lock.packages.sympy.version, mpmath: lock.packages.mpmath.version }));
let total = 0;
for (const f of await readdir(dir)) total += (await stat(path.join(dir, f))).size;
console.log(`engine ${stamp}: lib.zip ${(size / 1e6).toFixed(1)} MB, everything ${(total / 1e6).toFixed(1)} MB before compression`);
process.exit(0);
