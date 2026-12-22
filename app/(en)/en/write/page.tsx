import type { Metadata } from "next";
import { Shell } from "../../../../components/Shell.tsx";
import { Write } from "../../../../components/Write.tsx";
import { T } from "../../../../lib/words.ts";

export const metadata: Metadata = { title: `${T.en.nav.write} · ${T.en.name}` };
export default function Page() { return <Shell lang="en" here="write"><main><h1 className="away">{T.en.heroWrite}</h1><Write lang="en" /></main></Shell>; }
