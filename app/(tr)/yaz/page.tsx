import type { Metadata } from "next";
import { page } from "../../../lib/site.ts";
import { Shell } from "../../../components/Shell.tsx";
import { Write } from "../../../components/Write.tsx";
import { T } from "../../../lib/words.ts";

export const metadata: Metadata = page("tr", "write", T.tr.nav.write);
export default function Page() { return <Shell lang="tr" here="write"><main><h1 className="away">{T.tr.heroWrite}</h1><Write lang="tr" /></main></Shell>; }
