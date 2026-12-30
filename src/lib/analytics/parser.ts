
import {
  LiveSession,
  AnalyticsImportResult,
  DEFAULT_ANALYTICS_TIMEZONE,
} from "./types";

function parseNumber(value: string): number {
  const cleaned = value.trim();

  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(cleaned)) {
    throw new Error(`Invalid number: ${value}`);
  }

  const number = Number(cleaned.replace(/,/g, ""));

  if (!Number.isSafeInteger(number) || number < 0) {
    throw new Error(`Invalid number: ${value}`);
  }

  return number;
}

function parseDuration(value: string): number {
  const text = value.trim();

  const match = text.match(
    /^(?:(\d+)h\s*)?(?:(\d+)m\s*)?(?:(\d+)s)?$/
  );

  if (!match || !text) {
    throw new Error(`Invalid duration: ${value}`);
  }

  const seconds =
    Number(match[1] || 0) * 3600 +
    Number(match[2] || 0) * 60 +
    Number(match[3] || 0);

  if (!Number.isSafeInteger(seconds)) {
    throw new Error(`Invalid duration: ${value}`);
  }

  return seconds;
}

function parseStartTime(
  value: string,
  timeZone: string
): string {
  const match = value.trim().match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})$/
  );

  if (!match) {
    throw new Error(`Invalid start time: ${value}`);
  }

  const [, month, day, year, hour, minute, second] = match;

  const target = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second)
  );

  const date = new Date(target);

  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() + 1 !== Number(month) ||
    date.getUTCDate() !== Number(day) ||
    date.getUTCHours() !== Number(hour) ||
    date.getUTCMinutes() !== Number(minute) ||
    date.getUTCSeconds() !== Number(second)
  ) {
    throw new Error(`Invalid calendar date: ${value}`);
  }

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  function localTimestamp(timestamp: number): number {
    const parts = formatter.formatToParts(
      new Date(timestamp)
    );

    const get = (type: string) =>
      Number(parts.find((p) => p.type === type)?.value);

    return Date.UTC(
      get("year"),
      get("month") - 1,
      get("day"),
      get("hour"),
      get("minute"),
      get("second")
    );
  }

  const offsets = new Set<number>();

  for (const hours of [-24, 0, 24]) {
    const probe = target + hours * 3600000;
    offsets.add(localTimestamp(probe) - probe);
  }

  const candidates = [...offsets]
    .map((offset) => target - offset)
    .filter((timestamp) =>
      localTimestamp(timestamp) === target
    );

  if (candidates.length !== 1) {
    throw new Error(
      `Ambiguous or nonexistent local time: ${value}`
    );
  }

  return new Date(candidates[0]).toISOString();
}

const HEADERS = new Set([
  "live cover",
  "live streams",
  "live streams live cover",
  "replay status",
  "end time",
  "live type",
  "diamonds",
  "diamonds from multi-guest (as host)",
  "impressions",
  "viewers",
  "pcu",
  "live duration",
  "acu",
  "avg. watch duration per viewer",
  "commenters",
  "new followers",
  "gifts",
  "gifters",
  "start time",
  "analytics",
]);

export function parseTikTokAnalytics(
  rawText: string,
  creatorId: string,
  timeZone: string = DEFAULT_ANALYTICS_TIMEZONE
): AnalyticsImportResult {
  if (!creatorId.trim()) {
    throw new Error("A creator must be selected.");
  }

  const sessions: LiveSession[] = [];
  const errors: AnalyticsImportResult["errors"] = [];
  const seen = new Set<string>();

  let duplicateCount = 0;
  let totalRows = 0;

  const importedAt = new Date().toISOString();
  const lines = rawText.split(/\r?\n/);

  // Backstage may place optional session fields on separate lines.
  const timestampPattern =
    /^\d{1,2}\/\d{1,2}\/\d{4}\s+\d{1,2}:\d{2}:\d{2}$/;

  for (let i = 0; i < lines.length; i++) {
    const fields = lines[i].trim()
      .split(/\t+| {2,}/)
      .map(value => value.trim());

    if (
      ![13, 14].includes(fields.length) ||
      !timestampPattern.test(fields[12])
    ) {
      continue;
    }

    const inlineEndTime = fields.length === 14;
    const endTime = inlineEndTime
      ? fields[13]
      : lines[i + 1]?.trim() ?? "";

    const consumedLines = inlineEndTime ? 1 : 2;
    const liveType =
      lines[i + consumedLines]?.trim() ?? "";

    if (
      !timestampPattern.test(endTime) ||
      !/^Normal$/i.test(liveType)
    ) {
      continue;
    }

    // Convert to the existing validated date-first extended layout.
    lines[i] = [
      fields[12], endTime, fields[5],
      fields[2], fields[3], fields[4],
      fields[6], fields[7], fields[8],
      fields[9], fields[0], fields[1],
      fields[10], fields[11], liveType
    ].join("\t");

    for (let offset = 1; offset <= consumedLines; offset++) {
      lines[i + offset] = "";
    }

    i += consumedLines;
  }

  lines.forEach((line, index) => {
    const trimmed = line.trim();

    if (!trimmed) return;

    if (
      /^Show\s+[\d,]+\s*[-–]\s*[\d,]+\s+out of\s+[\d,]+$/i.test(trimmed) ||
      /^(?:\d+\.\s*)?LIVE streams$/i.test(trimmed)
    ) {
      return;
    }

    let row = trimmed
      .replace(/&#x20;|&#32;|&nbsp;/gi, " ")
      .replace(/\u00a0/g, " ")
      .replace(/\\$/, "")
      .trim();

    // Handle a recognized Backstage header attached to the first row.
    row = row.replace(
      /^(?:\d+\.\s*)?LIVE streams\s+LIVE cover\s+Start time\s+LIVE duration\s+Impressions\s+Viewers\s+PCU\s+ACU\s+Avg\. watch duration per viewer\s+Commenters\s+New followers\s+Diamonds\s+Diamonds from multi-guest \(as host\)\s+Gifts\s+Gifters\s+Analytics\s*/i,
      ""
    ).trim();

    row = row.replace(
      /^Analytics\s+(?=\d{1,2}\/\d{1,2}\/\d{4})/i,
      ""
    ).trim();

    if (!row) return;

    if (
      HEADERS.has(
        row.toLowerCase().replace(/\s+/g, " ")
      )
    ) {
      return;
    }

    let columns = row
      .split(/\t+| {2,}/)
      .map((column) => column.trim());

    const datePattern =
      /^\d{1,2}\/\d{1,2}\/\d{4}\s+\d{1,2}:\d{2}:\d{2}$/;

    // Normalize the extended Backstage layout.
    if (
      columns.length === 15 &&
      datePattern.test(columns[0])
    ) {
      try {
        const start = parseStartTime(columns[0], timeZone);
        const end = parseStartTime(columns[1], timeZone);

        if (Date.parse(end) < Date.parse(start)) {
          throw new Error("End time precedes start time.");
        }

        if (!columns[14].trim()) {
          throw new Error("Missing Live type.");
        }

        const order = [
          10, 11, 3, 4, 5, 2, 6,
          7, 8, 9, 12, 13, 0
        ];

        columns = order.map(index => columns[index]);
      } catch (error) {
        totalRows++;
        errors.push({
          line: index + 1,
          message:
            error instanceof Error
              ? error.message
              : "Invalid extended analytics row.",
          raw: line,
        });
        return;
      }
    }

    // Normalize the known date-first Backstage layout.
    if (
      columns.length === 13 &&
      datePattern.test(columns[0])
    ) {
      const order = [
        9, 10, 2, 3, 4, 1, 5,
        6, 7, 8, 11, 12, 0
      ];

      columns = order.map(index => columns[index]);
    }

    if (
      columns.every((column) =>
        HEADERS.has(column.toLowerCase())
      )
    ) {
      return;
    }

    totalRows++;

    try {
      if (columns.length !== 13) {
        throw new Error(
          `Expected a supported 13 or 15-column layout, found ${columns.length}`
        );
      }

      const startTime = parseStartTime(
        columns[12],
        timeZone
      );

      const id = `${creatorId}:${startTime}`;

      const session: LiveSession = {
        id,
        creatorId,

        startTime,
        sourceStartTime: columns[12],
        sourceTimeZone: timeZone,

        diamonds: parseNumber(columns[0]),
        multiGuestDiamonds: parseNumber(columns[1]),
        impressions: parseNumber(columns[2]),
        viewers: parseNumber(columns[3]),
        peakConcurrentViewers: parseNumber(columns[4]),
        durationSeconds: parseDuration(columns[5]),
        averageConcurrentViewers: parseNumber(columns[6]),
        averageWatchSeconds: parseDuration(columns[7]),
        commenters: parseNumber(columns[8]),
        newFollowers: parseNumber(columns[9]),
        gifts: parseNumber(columns[10]),
        gifters: parseNumber(columns[11]),

        importedAt,
      };

      if (session.durationSeconds <= 0) {
        throw new Error("Live duration must be positive.");
      }

      if (seen.has(id)) {
        duplicateCount++;
        return;
      }

      seen.add(id);
      sessions.push(session);
    } catch (error) {
      errors.push({
        line: index + 1,
        message:
          error instanceof Error
            ? error.message
            : "Unknown parsing error",
        raw: line,
      });
    }
  });

  return {
    sessions,
    errors,
    duplicateCount,
    totalRows,
  };
}
