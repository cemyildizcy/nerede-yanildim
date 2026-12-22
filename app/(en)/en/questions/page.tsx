import type { Metadata } from "next";
import { page } from "../../../../lib/site.ts";
import { Bank } from "../../../../components/Bank.tsx";
import { Shell } from "../../../../components/Shell.tsx";
import { T } from "../../../../lib/words.ts";

export const metadata: Metadata = page("en", "bank", T.en.nav.bank);
export default function Page() { return <Shell lang="en" here="bank"><Bank lang="en" /></Shell>; }
