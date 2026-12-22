import type { Metadata } from "next";
import { How } from "../../../../components/How.tsx";
import { Shell } from "../../../../components/Shell.tsx";
import { T } from "../../../../lib/words.ts";

export const metadata: Metadata = { title: `${T.en.nav.how} · ${T.en.name}` };
export default function Page() { return <Shell lang="en" here="how"><How lang="en" /></Shell>; }
