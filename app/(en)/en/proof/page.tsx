import type { Metadata } from "next";
import { Shell } from "../../../../components/Shell.tsx";
import { ProofPage } from "../../../../components/ProofPage.tsx";
import { T } from "../../../../lib/words.ts";

export const metadata: Metadata = { title: `${T.en.proofs} · ${T.en.name}` };
export default function Page() { return <Shell lang="en" here="proof"><ProofPage lang="en" /></Shell>; }
