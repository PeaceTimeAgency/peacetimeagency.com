import { assertBackstageCreator } from "./html-tables";
import { extractMonthlyOverviewSections } from "./monthly-extract";
import {
  parseMonthlyValue,
  parseMonthlyChange
} from "./monthly-values";
import type { MonthlyValueKind } from "./monthly-values";
import type {
  MonthlyOverview,
  MonthlyOverviewParseResult,
  OverviewMetric
} from "./monthly-types";

function isoDate(raw: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw);

  if (!match) throw new Error("Invalid comparison date.");

  const iso = `${match[3]}-${match[1]}-${match[2]}`;
  const date = new Date(`${iso}T00:00:00Z`);

  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== iso
  ) {
    throw new Error("Invalid comparison date.");
  }

  return iso;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function parseMonthlyOverview(
  html: string,
  creatorId: string,
  expectedUsername: string
): MonthlyOverviewParseResult {
  const warnings: string[] = [];

  try {
    if (!creatorId.trim()) {
      throw new Error("Creator ID is required.");
    }

    assertBackstageCreator(html, expectedUsername);

    const sections = extractMonthlyOverviewSections(html);

    let previousPeriodStart: string | null = null;
    let previousPeriodEnd: string | null = null;

    function metric(
      section: string,
      label: string,
      nextLabel: string | null,
      kind: MonthlyValueKind
    ): OverviewMetric {
      const startToken = label + " ";
      const start = section.indexOf(startToken);

      if (
        start === -1 ||
        section.indexOf(startToken, start + startToken.length) !== -1
      ) {
        throw new Error(`Missing or ambiguous metric: ${label}`);
      }

      const valueStart = start + startToken.length;

      const end = nextLabel
        ? section.indexOf(" " + nextLabel, valueStart)
        : section.length;

      if (end === -1) {
        throw new Error(`Missing metric boundary: ${label}`);
      }

      const raw = section.slice(valueStart, end).trim();

      const match = /^(.+?)\s+vs\.\s+(\d{2}\/\d{2}\/\d{4})\s+[–—-]\s+(\d{2}\/\d{2}\/\d{4})\s+(.+?)(?:\s+([+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|∞)%|--|—|-|N\/A))?$/i
        .exec(raw);

      if (!match) {
        if (/\bvs\.?\s/i.test(raw)) {
          throw new Error(`Unsupported metric format: ${label}`);
        }

        const current = parseMonthlyValue(raw, kind);

        if (current.value === null) {
          warnings.push(`${label} is unavailable.`);
        }

        return {
          value: current.value,
          displayValue: current.displayValue,
          approximate: current.approximate,
          previousValue: null,
          previousDisplayValue: null,
          previousApproximate: false,
          changePercent: null
        };
      }

      const from = isoDate(match[2]);
      const to = isoDate(match[3]);

      if (from > to || to >= sections.periodStart) {
        throw new Error("Invalid previous reporting period.");
      }

      if (
        previousPeriodStart !== null &&
        (
          previousPeriodStart !== from ||
          previousPeriodEnd !== to
        )
      ) {
        throw new Error("Inconsistent comparison periods.");
      }

      previousPeriodStart = from;
      previousPeriodEnd = to;

      const current = parseMonthlyValue(match[1], kind);
      if (
        match[5] === undefined &&
        !/^(?:--|—|-|N\/A)$/i.test(match[4])
      ) {
        throw new Error(`Missing comparison change: ${label}`);
      }

      const previous = parseMonthlyValue(match[4], kind);
      const changePercent = parseMonthlyChange(match[5] ?? "");

      if (match[5] && /^[+-]?∞%$/.test(match[5])) {
        if (previous.value !== 0) {
          throw new Error("Invalid monthly percentage change.");
        }

        warnings.push(`${label}: percentage change is undefined.`);
      }

      if (current.value === null) {
        warnings.push(`${label} is unavailable.`);
      }

      return {
        value: current.value,
        displayValue: current.displayValue,
        approximate: current.approximate,
        previousValue: previous.value,
        previousDisplayValue: previous.displayValue,
        previousApproximate: previous.approximate,
        changePercent
      };
    }

    function traffic(label: string): number | null {
      const pattern = new RegExp(
        "(?:^|\\s)" +
        escapeRegex(label) +
        "\\s+(\\d+(?:\\.\\d+)?%|--|—|-|N/A)(?=\\s|$)",
        "g"
      );

      const matches = [
        ...sections.trafficSources.matchAll(pattern)
      ];

      if (matches.length !== 1) {
        throw new Error(`Missing or ambiguous traffic source: ${label}`);
      }

      const result = parseMonthlyValue(
        matches[0][1], "percentage"
      );

      if (result.value === null) {
        warnings.push(`${label} traffic is unavailable.`);
      }

      return result.value;
    }

    const core = sections.coreMetrics;
    const live = sections.liveAnalytics;

    const overview: MonthlyOverview = {
      schemaVersion: 1,
      creatorId,
      month: sections.periodStart.slice(0, 7),
      periodStart: sections.periodStart,
      periodEnd: sections.periodEnd,
      previousPeriodStart: null,
      previousPeriodEnd: null,
      sourceTimeZone: "UTC",

      diamonds: metric(
        core, "Diamonds", "Valid go LIVE days", "count"
      ),

      validLiveDays: metric(
        core, "Valid go LIVE days",
        "Avg. watch duration per viewer", "count"
      ),

      averageWatchSeconds: metric(
        core, "Avg. watch duration per viewer",
        "LIVE duration", "duration"
      ),

      durationSeconds: metric(
        core, "LIVE duration", "LIVE streams", "duration"
      ),

      liveStreams: metric(
        core, "LIVE streams", "New followers", "count"
      ),

      newFollowers: metric(
        core, "New followers", null, "count"
      ),

      tapThroughRate: metric(
        live, "Tap-through rate", "Gifting rate", "percentage"
      ),

      giftingRate: metric(
        live, "Gifting rate", "Traffic sources", "percentage"
      ),

      trafficSources: {
        liveFeed: traffic("LIVE feed"),
        forYouFeed: traffic("For You feed"),
        following: traffic("Following"),
        share: traffic("Share"),
        other: traffic("Other")
      },

      importedAt: new Date().toISOString(),
      source: "backstage-html"
    };

    overview.previousPeriodStart = previousPeriodStart;
    overview.previousPeriodEnd = previousPeriodEnd;

    const reportingDays =
      (
        Date.parse(overview.periodEnd) -
        Date.parse(overview.periodStart)
      ) / 86400000 + 1;

    if (
      overview.validLiveDays.value !== null &&
      overview.validLiveDays.value > reportingDays
    ) {
      throw new Error("Valid Live days exceed reporting period.");
    }

    const trafficValues = Object.values(overview.trafficSources);

    if (trafficValues.every(value => value !== null)) {
      const total = trafficValues.reduce<number>(
        (sum, value) => sum + (value ?? 0), 0
      );

      if (Math.abs(total - 100) > 1) {
        warnings.push("Traffic percentages do not total approximately 100%.");
      }
    }

    return {
      overview,
      errors: [],
      warnings
    };

  } catch (error) {
    return {
      overview: null,
      errors: [
        error instanceof Error
          ? error.message
          : "Monthly overview parsing failed."
      ],
      warnings
    };
  }
}
