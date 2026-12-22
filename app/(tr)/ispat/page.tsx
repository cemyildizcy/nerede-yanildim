import type { Metadata } from "next";
import { Shell } from "../../../components/Shell.tsx";
import { ProofPage } from "../../../components/ProofPage.tsx";
import { T } from "../../../lib/words.ts";

export const metadata: Metadata = { title: `${T.tr.proofs} · ${T.tr.name}` };
export default function Page() { return <Shell lang="tr" here="proof"><ProofPage lang="tr" /></Shell>; }
