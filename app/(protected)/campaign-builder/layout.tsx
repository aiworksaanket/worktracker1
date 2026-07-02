import { CampaignBuilderNav } from "@/components/campaign-builder-nav";

export default function CampaignBuilderLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background">
      {/* Same header pattern as Campaign Timeline — title only, full-width bar */}
      <header className="sticky top-0 z-10 flex h-16 items-center border-b border-border bg-card/80 px-8 backdrop-blur-md">
        <h2 className="text-lg font-bold text-foreground">Campaign Builder</h2>
      </header>

      {/* Tab navigation sits below the header, aligned to page content width */}
      <div className="mx-auto w-full max-w-[1100px] px-8 pt-8">
        <CampaignBuilderNav />
      </div>

      {children}
    </div>
  );
}
