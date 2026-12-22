import type { Metadata } from "next";
import { page } from "../../../../lib/site.ts";
import { Shell } from "../../../../components/Shell.tsx";
import { ProofPage } from "../../../../components/ProofPage.tsx";
import { T } from "../../../../lib/words.ts";

export const metadata: Metadata = page("en", "proof", T.en.proofs);
export default function Page() { return <Shell lang="en" here="proof"><ProofPage lang="en" /></Shell>; }
