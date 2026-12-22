import type { Metadata } from "next";
import { page } from "../../../../lib/site.ts";
import { How } from "../../../../components/How.tsx";
import { Shell } from "../../../../components/Shell.tsx";
import { T } from "../../../../lib/words.ts";

export const metadata: Metadata = page("en", "how", T.en.nav.how);
export default function Page() { return <Shell lang="en" here="how"><How lang="en" /></Shell>; }
