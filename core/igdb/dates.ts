export type DatePrecision = "day" | "month" | "quarter" | "year" | "unknown";

export interface PartialDate {
  /** ISO date, the first day that fits the precision. */
  date: string | null;
  precision: DatePrecision;
  label: string;
}

interface IgdbDate {
  date?: number;
  date_format?: number;
  human?: string;
  y?: number;
  m?: number;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const UNKNOWN: PartialDate = { date: null, precision: "unknown", label: "To be announced" };

/**
 * Reads a release date with the precision IGDB gives it. For "2027" IGDB still
 * sends a full timestamp, which must not turn into a day nobody announced.
 */
export function readReleaseDate(release: IgdbDate): PartialDate {
  const moment = release.date === undefined ? null : new Date(release.date * 1000);
  const year = release.y ?? moment?.getUTCFullYear();
  if (year === undefined) return UNKNOWN;
  switch (release.date_format) {
    case 0: {
      if (!moment) return forYear(year);
      return { date: moment.toISOString().slice(0, 10), precision: "day", label: dayLabel(moment) };
    }
    case 1: {
      const month = release.m ?? (moment ? moment.getUTCMonth() + 1 : undefined);
      if (month === undefined || month < 1 || month > 12) return forYear(year);
      return { date: isoDay(year, month), precision: "month", label: `${MONTHS[month - 1]} ${year}` };
    }
    case 2:
      return forYear(year);
    case 3:
    case 4:
    case 5:
    case 6: {
      const quarter = release.date_format - 2;
      return { date: isoDay(year, quarter * 3 - 2), precision: "quarter", label: `Q${quarter} ${year}` };
    }
    case 7:
      return UNKNOWN;
    default:
      // No format or one we don't know: the year is the part we can trust.
      return forYear(year);
  }
}

function forYear(year: number): PartialDate {
  return { date: isoDay(year, 1), precision: "year", label: String(year) };
}

function isoDay(year: number, month: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01`;
}

function dayLabel(date: Date): string {
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}
