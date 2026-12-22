import type { Metadata } from "next";
import { Bank } from "../../../components/Bank.tsx";
import { Shell } from "../../../components/Shell.tsx";
import { T } from "../../../lib/words.ts";

export const metadata: Metadata = { title: `${T.tr.nav.bank} · ${T.tr.name}` };
export default function Page() { return <Shell lang="tr" here="bank"><Bank lang="tr" /></Shell>; }
