import type { Metadata } from "next";
import { page } from "../../../../lib/site.ts";
import { Shell } from "../../../../components/Shell.tsx";
import { Write } from "../../../../components/Write.tsx";
import { T } from "../../../../lib/words.ts";

export const metadata: Metadata = page("en", "write", T.en.nav.write);
export default function Page() { return <Shell lang="en" here="write"><main><h1 className="away">{T.en.heroWrite}</h1><Write lang="en" /></main></Shell>; }
