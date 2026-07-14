import Link from "next/link";
import { notFound } from "next/navigation";

import {
  PACING_VIEW_LABELS,
  PACING_VIEW_SLUGS,
  tacticSlugToName,
} from "@/lib/pacing/constants";

type Props = {
  params: Promise<{ viewSlug: string; tacticSlug: string }>;
};

export default async function PacingTacticDetailPage({ params }: Props) {
  const { viewSlug, tacticSlug } = await params;

  if (!PACING_VIEW_SLUGS.includes(viewSlug as (typeof PACING_VIEW_SLUGS)[number])) {
    notFound();
  }

  const viewLabel = PACING_VIEW_LABELS[viewSlug] ?? viewSlug;

  const tacticName = tacticSlugToName(tacticSlug);
  if (!tacticName) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 flex h-16 items-center border-b border-border bg-card/80 px-8 backdrop-blur-md">
        <div>
          <p className="text-xs font-medium text-muted-foreground">
            <Link href="/pacing" className="hover:text-foreground">
              Pacing
            </Link>
            {" > "}
            <Link
              href={`/pacing/${viewSlug}`}
              className="hover:text-foreground"
            >
              {viewLabel}
            </Link>
            {" > "}
            {tacticName}
          </p>
          <h2 className="text-lg font-bold text-foreground">
            {tacticName} — Pacing Detail
          </h2>
        </div>
      </header>
      <main className="mx-auto max-w-[1440px] px-8 py-12">
        <div className="rounded-xl border border-dashed border-border bg-card p-12 text-center">
          <p className="text-sm font-semibold text-foreground">
            Tactic detail view coming soon
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Routing is ready for {tacticName}. Campaign-level pacing tables will
            be added in a later phase.
          </p>
          <Link
            href={`/pacing/${viewSlug}`}
            className="mt-6 inline-block text-sm font-semibold text-primary hover:underline"
          >
            Back to {viewLabel} overview
          </Link>
        </div>
      </main>
    </div>
  );
}
