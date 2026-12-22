import type { Metadata } from "next";
import { page } from "../../../lib/site.ts";
import { Shell } from "../../../components/Shell.tsx";
import { ProofPage } from "../../../components/ProofPage.tsx";
import { T } from "../../../lib/words.ts";

export const metadata: Metadata = page("tr", "proof", T.tr.proofs);
export default function Page() { return <Shell lang="tr" here="proof"><ProofPage lang="tr" /></Shell>; }
