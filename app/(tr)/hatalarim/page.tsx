import type { Metadata } from "next";
import { Mistakes } from "../../../components/Mistakes.tsx";
import { Shell } from "../../../components/Shell.tsx";
import { T } from "../../../lib/words.ts";

export const metadata: Metadata = { title: `${T.tr.nav.mistakes} · ${T.tr.name}` };
export default function Page() { return <Shell lang="tr" here="mistakes"><Mistakes lang="tr" /></Shell>; }
