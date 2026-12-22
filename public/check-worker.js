// Runs the engine away from the page. Receives parsed trees, never text to be evaluated.
let ready = null;

// counts what arrives, so that the page can show how far the download is
function count(total) {
  const plain = self.fetch;
  let got = 0, shown = -1;
  self.fetch = async (...args) => {
    const r = await plain(...args);
    if (!r.ok || !r.body) return r;
    const tap = new TransformStream({ transform(chunk, out) {
      got += chunk.byteLength;
      const percent = Math.min(99, Math.floor((100 * got) / total));
      if (percent !== shown) self.postMessage({ type: "progress", percent: (shown = percent) });
      out.enqueue(chunk);
    } });
    return new Response(r.body.pipeThrough(tap), { status: r.status, headers: r.headers });
  };
  return () => { self.fetch = plain; };
}

async function start() {
  const { stamp, bytes } = await (await fetch("/engine/manifest.json", { cache: "no-cache" })).json();
  const done = bytes ? count(bytes) : () => {};
  const base = new URL(`/engine/${stamp}/`, self.location.origin).href;
  const lib = fetch(base + "lib.zip").then((r) => {
    if (!r.ok) throw new Error("lib " + r.status);
    return r.arrayBuffer();
  });
  const { loadPyodide } = await import(base + "pyodide.mjs");
  const [py, zip] = await Promise.all([loadPyodide({ indexURL: base }), lib]);
  py.FS.writeFile("/lib.zip", new Uint8Array(zip));
  py.runPython("import sys; sys.path.insert(0, '/lib.zip'); import checker");
  done();
  return py.globals.get("__import__")("checker").check_json;
}

self.onmessage = async ({ data }) => {
  try {
    ready ??= start();
    const check = await ready;
    self.postMessage({ type: "ready" });
    if (data.type !== "warm") self.postMessage({ type: "result", id: data.id, out: JSON.parse(check(data.lines)) });
  } catch (e) {
    ready = null;
    self.postMessage({ type: "failed", id: data.id, message: String(e).slice(0, 200) });
  }
};
