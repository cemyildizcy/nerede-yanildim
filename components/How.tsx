import gate from "../docs/gate1.json";
import type { Lang } from "../lib/kinds.ts";
import { HELP } from "../lib/help.ts";

const sets = Object.values(gate.sets) as Record<"right_steps" | "FALSE_ALARM" | "wrong_steps" | "found" | "MISSED", number>[];
const sum = (k: keyof (typeof sets)[number]): number => sets.reduce((a, s) => a + s[k], 0);

export function How({ lang }: { lang: Lang }) {
  const h = HELP[lang];
  const n = { right: sum("right_steps"), alarm: sum("FALSE_ALARM"), wrong: sum("wrong_steps"), found: sum("found"), missed: sum("MISSED") };
  return (
    <main className="book help">
      <h1>{h.title}</h1>
      <section className="page"><h2>{h.write}</h2><p>{h.writeLead}</p>
        <dl>{h.spelling.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl><p>{h.paste}</p></section>
      <section className="page"><h2>{h.decide}</h2>{h.decideText.map((p) => <p key={p}>{p}</p>)}</section>
      <section className="page"><h2>{h.trust}</h2><p>{h.numbers(n)}</p><p>{h.origin}</p></section>
      <section className="page"><h2>{h.limits}</h2><ul>{h.limitsText.map((p) => <li key={p}>{p}</li>)}</ul></section>
      <section className="page"><h2>{h.install}</h2>{h.installText.map((p) => <p key={p}>{p}</p>)}</section>
      <section className="page"><h2>{h.agents}</h2><p>{h.agentsText}</p></section>
      <section className="page"><h2>{h.privacy}</h2><p>{h.privacyText}</p>
        <p>{h.built} <a href="/engine-licences.txt">{h.licences}</a>. {h.contact} <a href="mailto:cemyildizcy@hotmail.com">cemyildizcy@hotmail.com</a></p></section>
    </main>
  );
}
