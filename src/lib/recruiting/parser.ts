import type {
  RecruitingMetric,
  RecruitingReportRow,
  RecruitingParseResult,
} from "./types";

function parseMetric(
  rawValue: string,
  rawChange: string,
  isRate: boolean
): RecruitingMetric {
  const valueText = rawValue.trim();
  const changeText = rawChange.trim();

  const valuePattern = isRate
    ? /^\d+(?:\.\d+)?%$/
    : /^(?:\d+|\d{1,3}(?:,\d{3})+)$/;

  if (!valuePattern.test(valueText)) {
    throw new Error("Invalid metric value.");
  }

  const value = Number(valueText.replace(/[,%]/g, ""));

  if (
    !Number.isFinite(value) ||
    value < 0 ||
    (isRate && value > 100) ||
    (!isRate && !Number.isSafeInteger(value))
  ) {
    throw new Error("Metric outside valid range.");
  }

  if (changeText === "∞%" || changeText === "+∞%") {
    return {
      value,
      change: null,
      infiniteChange: true,
    };
  }

  if (!/^[+-]?\d+(?:\.\d+)?%$/.test(changeText)) {
    throw new Error("Invalid comparison percentage.");
  }

  const change = Number(changeText.replace("%", ""));

  if (!Number.isFinite(change)) {
    throw new Error("Invalid comparison percentage.");
  }

  return {
    value,
    change,
    infiniteChange: false,
  };
}

export function parseRecruitingReport(
  raw: string
): RecruitingParseResult {
  const rows: RecruitingReportRow[] = [];
  const errors: string[] = [];

  if (
    typeof raw !== "string" ||
    !raw.trim() ||
    raw.length > 100000
  ) {
    return {
      rows,
      errors: ["Invalid or oversized recruiting report."],
    };
  }

  const tokens = raw
    .replace(/\r\n?/g, "\n")
    .split(/[\t\n]/)
    .map((value) => value.trim())
    .filter(Boolean);

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const seen = new Set<string>();

  for (let i = 0; i < tokens.length; i++) {
    const email = tokens[i].toLowerCase();

    if (!emailPattern.test(email)) continue;

    if (email.length > 254) {
      errors.push("Invalid email length.");
      continue;
    }

    if (seen.has(email)) {
      errors.push(`Duplicate report row: ${email}`);
      continue;
    }

    seen.add(email);

    try {
      const group = tokens[i - 1] ?? "";
      const values = tokens.slice(i + 1, i + 9);

      if (
        !group ||
        group.length > 200 ||
        emailPattern.test(group) ||
        values.length !== 8
      ) {
        throw new Error("Incomplete report row.");
      }

      rows.push({
        group,
        email,
        newCreators: parseMetric(
          values[0], values[1], false
        ),
        goLiveRate: parseMetric(
          values[2], values[3], true
        ),
        declineRate: parseMetric(
          values[4], values[5], true
        ),
        expirationRate: parseMetric(
          values[6], values[7], true
        ),
      });

      i += 8;
    } catch (error) {
      errors.push(
        `${email}: ${
          error instanceof Error
            ? error.message
            : "Invalid report row."
        }`
      );
    }
  }

  if (!rows.length) {
    errors.push("No valid recruiting records found.");
  }

  if (rows.length > 100) {
    return {
      rows: [],
      errors: ["Report exceeds 100 staff records."],
    };
  }

  return { rows, errors };
}
