import type { Metadata } from "next";
import { Bank } from "../../../../components/Bank.tsx";
import { Shell } from "../../../../components/Shell.tsx";
import { T } from "../../../../lib/words.ts";

export const metadata: Metadata = { title: `${T.en.nav.bank} · ${T.en.name}` };
export default function Page() { return <Shell lang="en" here="bank"><Bank lang="en" /></Shell>; }
