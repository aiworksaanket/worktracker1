type Props = {
  campaignName: string;
  region: string;
  tactic: string;
  totalItems: number;
  liveCount: number;
};

export function TrackerHeader({
  campaignName,
  region,
  tactic,
  totalItems,
  liveCount,
}: Props) {
  const progress =
    totalItems > 0 ? Math.round((liveCount / totalItems) * 100) : 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{campaignName}</h1>
        <p className="text-sm text-muted-foreground">
          {region} · {tactic}
        </p>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
        <span className="min-w-max text-sm font-medium">
          {progress}%{" "}
          <span className="text-muted-foreground font-normal">
            ({liveCount} / {totalItems})
          </span>
        </span>
      </div>
    </div>
  );
}
