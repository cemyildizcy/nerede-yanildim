import katex from "katex";

/** Prints LaTeX that comes from our own tree. The only command it trusts is our own class for the red pen. */
export function Maths({ tex, block = false, hidden = false }: { tex: string; block?: boolean; hidden?: boolean }) {
  const html = katex.renderToString(tex, {
    throwOnError: false, strict: false, displayMode: false, maxExpand: 200,
    trust: (c) => c.command === "\\htmlClass" && /^pen-(part|gap)$/.test(String((c as { class?: string }).class ?? "")),
  });
  return <span className={block ? "maths maths-block" : "maths"} aria-hidden={hidden || undefined} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Text with $maths$ inside. */
export function Rich({ text }: { text: string }) {
  return <>{text.split("$").map((part, i) => (i % 2 ? <Maths key={i} tex={part} /> : <span key={i}>{part}</span>))}</>;
}
