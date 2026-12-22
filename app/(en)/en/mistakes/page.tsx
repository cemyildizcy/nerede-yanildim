import type { Metadata } from "next";
import { page } from "../../../../lib/site.ts";
import { Mistakes } from "../../../../components/Mistakes.tsx";
import { Shell } from "../../../../components/Shell.tsx";
import { T } from "../../../../lib/words.ts";

export const metadata: Metadata = page("en", "mistakes", T.en.nav.mistakes);
export default function Page() { return <Shell lang="en" here="mistakes"><Mistakes lang="en" /></Shell>; }
