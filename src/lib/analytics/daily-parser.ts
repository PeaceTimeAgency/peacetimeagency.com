import type { BackstageTable } from "./html-tables";
import type {
  DailyPerformance,
  DailyPerformanceParseResult,
} from "./daily-types";

function missing(value: string): boolean {
  return /^(?:|--|—|-|N\/A)$/i.test(value.trim());
}

function count(
  value: string,
  signed = false
): number | null {
  if (missing(value)) return null;

  const pattern = signed
    ? /^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)$/
    : /^(?:\d+|\d{1,3}(?:,\d{3})+)$/;

  if (!pattern.test(value.trim())) {
    throw new Error("Invalid numeric value.");
  }

  const result = Number(value.replace(/,/g, ""));

  if (!Number.isSafeInteger(result)) {
    throw new Error("Numeric value exceeds safe limits.");
  }

  return result;
}

function percentage(value: string): number | null {
  if (missing(value)) return null;

  if (!/^\d+(?:\.\d+)?%$/.test(value.trim())) {
    throw new Error("Invalid percentage.");
  }

  const result = Number(value.trim().slice(0, -1));

  if (!Number.isFinite(result) || result < 0 || result > 100) {
    throw new Error("Percentage outside valid range.");
  }

  return result;
}

function duration(value: string): number | null {
  if (missing(value)) return null;

  const text = value.trim();

  if (text === "0") return 0;

  const match = text.match(
    /^(?:(\d+)h\s*)?(?:(\d+)m\s*)?(?:(\d+)s)?$/
  );

  if (!match || !match.slice(1).some(Boolean)) {
    throw new Error("Invalid duration.");
  }

  const result =
    Number(match[1] ?? 0) * 3600 +
    Number(match[2] ?? 0) * 60 +
    Number(match[3] ?? 0);

  if (!Number.isSafeInteger(result)) {
    throw new Error("Duration exceeds safe limits.");
  }

  return result;
}

function utcDate(value: string): string {
  const match = value.trim().match(
    /^(\d{2})\/(\d{2})\/(\d{4})\s*\(UTC\+00:00\)$/
  );

  if (!match) {
    throw new Error("Expected an explicit UTC date.");
  }

  const iso = `${match[3]}-${match[1]}-${match[2]}`;
  const parsed = new Date(`${iso}T00:00:00Z`);

  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== iso
  ) {
    throw new Error("Invalid calendar date.");
  }

  return iso;
}

const REQUIRED_HEADERS = [
  "date",
  "diamonds",
  "impressions",
  "viewers",
  "live duration",
  "avg. watch duration per viewer",
];

function normalize(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export function isDailyPerformanceTable(
  table: BackstageTable
): boolean {
  const headers = table.headers.map(normalize);

  return REQUIRED_HEADERS.every(
    header => headers.includes(header)
  );
}

export function parseDailyPerformance(
  table: BackstageTable,
  creatorId: string
): DailyPerformanceParseResult {
  if (!creatorId.trim()) {
    throw new Error("Missing creator identity.");
  }

  if (!isDailyPerformanceTable(table)) {
    throw new Error("Unsupported daily analytics table.");
  }

  const headers = table.headers.map(normalize);

  if (new Set(headers).size !== headers.length) {
    throw new Error("Duplicate analytics headers.");
  }

  const positions = new Map(
    headers.map((header, index) => [header, index])
  );

  const records: DailyPerformance[] = [];
  const errors: DailyPerformanceParseResult["errors"] = [];
  const seen = new Set<string>();
  const importedAt = new Date().toISOString();

  table.rows.forEach((row, index) => {
    let field = "row";

    try {
      if (row.length !== headers.length) {
        throw new Error("Column count does not match headers.");
      }

      const get = (header: string): string => {
        field = header;
        const position = positions.get(header);
        return position === undefined ? "" : row[position];
      };

      const date = utcDate(get("date"));

      if (seen.has(date)) {
        throw new Error("Duplicate daily record.");
      }

      const record: DailyPerformance = {
        schemaVersion: 1,
        creatorId,
        date,
        sourceTimeZone: "UTC",

        diamonds: count(get("diamonds")),
        multiGuestDiamonds:
          count(get("diamonds from multi-guest")),
        multiGuestHostDiamonds:
          count(get("diamonds from multi-guest (as host)")),
        multiGuestGuestDiamonds:
          count(get("diamonds from multi-guest (as guest)")),
        ownLiveDiamonds:
          count(get("diamonds from own live streams")),

        impressions: count(get("impressions")),
        reachedAudience: count(get("reached audience")),
        views: count(get("views")),
        viewers: count(get("viewers")),
        tapThroughRate: percentage(get("tap-through rate")),

        durationSeconds: duration(get("live duration")),
        averageWatchSeconds:
          duration(get("avg. watch duration per viewer")),

        newFollowers: count(get("new followers")),
        thirtyDayFollowerChange:
          count(get("30-day follower change"), true),

        gifts: count(get("gifts")),
        gifters: count(get("gifters")),
        giftingRate: percentage(get("gifting rate")),

        commenters: count(get("commenters")),
        commentingRate: percentage(get("commenting rate")),

        importedAt,
        source: "backstage-html",
      };

      seen.add(date);
      records.push(record);
    } catch (error) {
      errors.push({
        row: index + 1,
        field,
        message: error instanceof Error
          ? error.message
          : "Invalid daily analytics record.",
      });
    }
  });

  return {
    records,
    errors,
    totalRows: table.rows.length,
  };
}
