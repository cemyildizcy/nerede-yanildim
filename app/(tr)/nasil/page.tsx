import type { Metadata } from "next";
import { How } from "../../../components/How.tsx";
import { Shell } from "../../../components/Shell.tsx";
import { T } from "../../../lib/words.ts";

export const metadata: Metadata = { title: `${T.tr.nav.how} · ${T.tr.name}` };
export default function Page() { return <Shell lang="tr" here="how"><How lang="tr" /></Shell>; }
