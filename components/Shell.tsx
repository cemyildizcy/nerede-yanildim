import Link from "next/link";
import { Offline } from "./Offline.tsx";
import type { Lang } from "../lib/kinds.ts";
import { PATHS, T } from "../lib/words.ts";

type Where = keyof (typeof PATHS)["tr"];
/** Head of every page. The home page has its own big title. */
export function Shell({ lang, here, children }: { lang: Lang; here: Where; children: React.ReactNode }) {
  const t = T[lang], p = PATHS[lang], other = lang === "tr" ? "en" : "tr";
  const links: [Where, string][] = [["write", t.nav.write], ["bank", t.nav.bank], ["mistakes", t.nav.mistakes], ["how", t.nav.how]];
  return (
    <div className={`desk desk-${here}`}>
      <header className="top">
        {here !== "home" && <Link className="brand" href={p.home}>{t.name}</Link>}
        <nav aria-label={t.menu}>
          {links.map(([k, name]) => <Link key={k} href={p[k]} aria-current={k === here ? "page" : undefined}>{name}</Link>)}
          <Link href={PATHS[other][here]} hrefLang={other} lang={other} className="language">{t.other}</Link>
        </nav>
      </header>
      {children}
      <footer className="foot"><p>{t.privacy}</p><Offline lang={lang} /><p><a href="https://cemyildiz.net">{t.by}</a></p></footer>
    </div>
  );
}
