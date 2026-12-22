// Runs the engine away from the page. Receives parsed trees, never text to be evaluated.
let ready = null;

async function start() {
  const { stamp } = await (await fetch("/engine/manifest.json", { cache: "no-cache" })).json();
  const base = new URL(`/engine/${stamp}/`, self.location.origin).href;
  const lib = fetch(base + "lib.zip").then((r) => {
    if (!r.ok) throw new Error("lib " + r.status);
    return r.arrayBuffer();
  });
  const { loadPyodide } = await import(base + "pyodide.mjs");
  const [py, zip] = await Promise.all([loadPyodide({ indexURL: base }), lib]);
  py.FS.writeFile("/lib.zip", new Uint8Array(zip));
  py.runPython("import sys; sys.path.insert(0, '/lib.zip'); import checker");
  return py.globals.get("__import__")("checker").check_json;
}

self.onmessage = async ({ data }) => {
  try {
    ready ??= start();
    const check = await ready;
    if (data.type === "warm") self.postMessage({ type: "ready" });
    else self.postMessage({ type: "result", id: data.id, out: JSON.parse(check(data.lines)) });
  } catch (e) {
    ready = null;
    self.postMessage({ type: "failed", id: data.id, message: String(e).slice(0, 200) });
  }
};
