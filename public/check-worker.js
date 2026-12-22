// Runs the engine away from the page. Receives parsed trees, never text to be evaluated.
let ready = null;

const TRIES = 4;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/**
 * Every file is read to the end before it is handed on, and asked for again when the connection breaks in the middle.
 * Counts what arrives, so that the page can show how far the download is.
 */
function careful(total) {
  const plain = self.fetch;
  let got = 0, shown = -1;
  self.fetch = async (...args) => {
    for (let n = 1; ; n++) {
      let part = 0;
      try {
        const r = await plain(...args);
        if (r.status >= 500 && n < TRIES) throw new Error("status " + r.status);
        if (!r.ok || !r.body) return r;
        const chunks = [];
        for (const reader = r.body.getReader(); ;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          part += value.byteLength;
          got += value.byteLength;
          const percent = total ? Math.min(99, Math.floor((100 * got) / total)) : -1;
          if (percent > shown) self.postMessage({ type: "progress", percent: (shown = percent) });
        }
        return new Response(new Blob(chunks), { status: r.status, headers: { "Content-Type": r.headers.get("Content-Type") || "application/octet-stream" } });
      } catch (e) {
        got -= part;
        if (n >= TRIES) throw e;
        await wait(400 * 2 ** n);
      }
    }
  };
  return () => { self.fetch = plain; };
}

async function start() {
  let done = careful(0);
  try {
    const { stamp, bytes } = await (await fetch("/engine/manifest.json", { cache: "no-cache" })).json();
    done();
    done = careful(bytes);
    return await load(stamp);
  } finally {
    done();
  }
}

async function load(stamp) {
  const base = new URL(`/engine/${stamp}/`, self.location.origin).href;
  const lib = fetch(base + "lib.zip").then((r) => {
    if (!r.ok) throw new Error("lib " + r.status);
    return r.arrayBuffer();
  });
  lib.catch(() => undefined); // reported below, together with the rest
  // an import can't be repeated after it broke, so the scripts are brought into the browser's cache first
  await Promise.all(["pyodide.mjs", "pyodide.asm.mjs"].map((f) => fetch(base + f)));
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
    self.postMessage({ type: "ready" });
    if (data.type !== "warm") self.postMessage({ type: "result", id: data.id, out: JSON.parse(check(data.lines)) });
  } catch (e) {
    ready = null;
    self.postMessage({ type: "failed", id: data.id, message: String(e).slice(0, 200) });
  }
};
