import { PageHeader } from "@/components/page-header";

export default function CampaignBuilderLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background">
      <PageHeader title="Campaign Builder" />
      {children}
    </div>
  );
}
