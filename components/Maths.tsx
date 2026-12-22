import katex from "katex";

export function Maths({ tex, block = false }: { tex: string; block?: boolean }) {
  // the LaTeX is printed from our own tree, never copied from the input
  const html = katex.renderToString(tex, { throwOnError: false, strict: false, trust: false, displayMode: false, maxExpand: 200 });
  return <span className={block ? "maths maths-block" : "maths"} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Text with $maths$ inside. */
export function Rich({ text }: { text: string }) {
  return <>{text.split("$").map((part, i) => (i % 2 ? <Maths key={i} tex={part} /> : <span key={i}>{part}</span>))}</>;
}
