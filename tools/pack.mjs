// Turns the SymPy and mpmath wheels and our checker into one archive of compiled modules.
// Runs inside Pyodide, both when the website is built and when the command-line tool starts for the first time.
const SCRIPT = `
import compileall, pathlib, shutil, sys, zipfile
lib = pathlib.Path("/build/lib")
for w in pathlib.Path("/build").glob("*.whl"):
    zipfile.ZipFile(w).extractall(lib)
# Never needed here. sympy.parsing holds parse_expr, which evaluates text: it is not even shipped.
for d in ["sympy/parsing", "sympy/testing", "sympy/benchmarks", "sympy/physics"]:
    shutil.rmtree(lib / d, ignore_errors=True)
# solve() only asks whether something is a physical unit. It never is here.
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
import checker
notices = []
for w in sorted(pathlib.Path("/build").glob("*.whl")):
    z = zipfile.ZipFile(w)
    for n in sorted(z.namelist()):
        if "dist-info" in n and "LICENSE" in n.upper():
            notices.append(f"==== {w.name.split('-')[0]}\\n\\n" + z.read(n).decode("utf-8", "replace"))
pathlib.Path("/build/notices.txt").write_text("\\n\\n".join(notices))
`;

/** wheels: { file name: Uint8Array }, checker: { file name: source } */
export function pack(py, wheels, checker) {
  py.FS.mkdirTree("/build/lib/checker");
  for (const [name, bytes] of Object.entries(wheels)) py.FS.writeFile("/build/" + name, bytes);
  for (const [name, text] of Object.entries(checker)) py.FS.writeFile("/build/lib/checker/" + name, text);
  py.runPython(SCRIPT);
  return { lib: py.FS.readFile("/build/lib.zip"), notices: py.FS.readFile("/build/notices.txt") };
}
