import type { Metadata } from "next";
import { Mistakes } from "../../../../components/Mistakes.tsx";
import { Shell } from "../../../../components/Shell.tsx";
import { T } from "../../../../lib/words.ts";

export const metadata: Metadata = { title: `${T.en.nav.mistakes} · ${T.en.name}` };
export default function Page() { return <Shell lang="en" here="mistakes"><Mistakes lang="en" /></Shell>; }
