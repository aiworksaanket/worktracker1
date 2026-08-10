const MONTH_PATTERN =
  /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\b/i;

const MONTH_NAME_TO_NUMBER: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

export type EvergreenMonthYear = {
  year: number;
  month: number;
};

function monthFromIsoDate(iso: string | null | undefined): EvergreenMonthYear | null {
  if (!iso) return null;
  const match = iso.match(/^(\d{4})-(\d{2})-\d{2}$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return null;
  return { year, month };
}

function monthFromCampaignName(name: string): EvergreenMonthYear | null {
  const match = name.match(MONTH_PATTERN);
  if (!match) return null;

  const month = MONTH_NAME_TO_NUMBER[match[0].toLowerCase()];
  if (!month) return null;

  const yearMatch = name.match(/\b(19|20)\d{2}\b/);
  const year = yearMatch ? Number(yearMatch[0]) : new Date().getFullYear();
  if (year < 2000 || year > 2100) return null;

  return { year, month };
}

/**
 * Resolve Evergreen month/year for the first-of-month live date.
 * Primary: campaign start_date, then end_date.
 * Fallback: month token in campaign name (+ year in name when present).
 */
export function resolveEvergreenMonthYear(input: {
  campaignName: string;
  startDate: string | null;
  endDate: string | null;
}): EvergreenMonthYear {
  const fromStart = monthFromIsoDate(input.startDate);
  if (fromStart) return fromStart;

  const fromEnd = monthFromIsoDate(input.endDate);
  if (fromEnd) return fromEnd;

  const fromName = monthFromCampaignName(input.campaignName);
  if (fromName) return fromName;

  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

/** YYYY-MM-DD for the first day of the resolved campaign month. */
export function evergreenFirstDayKey(monthYear: EvergreenMonthYear): string {
  return `${monthYear.year}-${String(monthYear.month).padStart(2, "0")}-01`;
}
