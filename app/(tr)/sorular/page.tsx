import type { Metadata } from "next";
import { page } from "../../../lib/site.ts";
import { Bank } from "../../../components/Bank.tsx";
import { Shell } from "../../../components/Shell.tsx";
import { T } from "../../../lib/words.ts";

export const metadata: Metadata = page("tr", "bank", T.tr.nav.bank);
export default function Page() { return <Shell lang="tr" here="bank"><Bank lang="tr" /></Shell>; }
