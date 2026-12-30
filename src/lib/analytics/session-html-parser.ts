import {
  assertBackstageCreator,
  readBackstageTables,
} from "./html-tables";
import { parseTikTokAnalytics } from "./parser";

const SESSION_HEADERS = [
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
];

function normalize(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export function parseBackstageSessions(
  html: string,
  creatorId: string,
  expectedUsername: string,
  timeZone: string
) {
  assertBackstageCreator(html, expectedUsername);

  const tables = readBackstageTables(html);

  const matches = tables.filter(table => {
    const headers = table.headers.map(normalize);
    return SESSION_HEADERS.every(header =>
      headers.includes(header)
    );
  });

  if (matches.length !== 1) {
    throw new Error(
      "Missing or ambiguous individual Live stream table."
    );
  }

  const table = matches[0];
  const headers = table.headers.map(normalize);

  if (new Set(headers).size !== headers.length) {
    throw new Error("Duplicate session table headers.");
  }

  const positions = SESSION_HEADERS.map(header =>
    headers.indexOf(header)
  );

  if (table.rows.length > 1000) {
    throw new Error("Too many individual Live sessions.");
  }

  const rawText = table.rows.map(row => {
    if (row.length !== headers.length) {
      throw new Error("Invalid session table column count.");
    }

    const values = positions.map(position => row[position]);

    if (values.some(value =>
      !value.trim() || /[\t\r\n]/.test(value)
    )) {
      throw new Error("Missing or invalid session field.");
    }

    const endPosition = headers.indexOf("end time");

    // End time is optional when the column is disabled.
    // All stored analytics fields remain required.
    if (endPosition === -1) {
      return values.join(String.fromCharCode(9));
    }

    const endTime = row[endPosition];

    if (!endTime.trim() || /[\t\r\n]/.test(endTime)) {
      throw new Error("Missing or invalid end time.");
    }

    const extended = [
      values[12],
      endTime,
      values[5],
      values[2],
      values[3],
      values[4],
      values[6],
      values[7],
      values[8],
      values[9],
      values[0],
      values[1],
      values[10],
      values[11],
      "HTML import",
    ];

    return extended.join(String.fromCharCode(9));
  }).join("\n");

  const result = parseTikTokAnalytics(
    rawText,
    creatorId,
    timeZone
  );

  return {
    ...result,
    rawText,
  };
}
