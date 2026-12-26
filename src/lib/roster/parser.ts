import "server-only";

import { readSheet } from "read-excel-file/node";

import {
  ROSTER_SCHEMA_VERSION,
  MAX_ROSTER_ROWS,
  MAX_ROSTER_FILE_BYTES,
  type AgencyRosterCreator,
  type RosterParseResult,
} from "./types";

const EXPECTED_HEADERS = [
  "Creator ID:",
  "Creator's username",
  "Group",
  "Creator Network manager",
  "Graduation status",
  "Tier status",
  "Tier last month",
  "Relationship status",
  "Subscription status",
  "Join time",
  "Days since joining",
  "Invitation type",
  "Invited by",
  "Promote permission",
  "Last LIVE",
  "Notes",
  "Followers",
  "Videos",
  "Likes",
  "Diamonds in L30D",
  "Valid go LIVE days in L30D",
  "LIVE duration in L30D",
  "Diamonds from Fan Club in L30D",
  "Active fans from Fan Club in L30D",
  "Content type",
  "Management relationship dates",
  "Renewed management relationship dates",
  "Achieved Star Creator",
  "Star Creator days this month",
] as const;

function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function nullableText(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }

  const text = String(value).trim();

  if (!text || text === "-" || text === "--") {
    return null;
  }

  return text;
}

function nullableNumber(value: unknown): number | null {
  const text = nullableText(value);

  if (text === null) return null;

  if (!/^\d+(\.\d+)?$/.test(text)) {
    throw new Error("Invalid numeric value.");
  }

  const number = Number(text);

  if (
    !Number.isFinite(number) ||
    number < 0 ||
    number > Number.MAX_SAFE_INTEGER
  ) {
    throw new Error("Numeric value out of range.");
  }

  return number;
}

function nullableBoolean(value: unknown): boolean | null {
  const text = nullableText(value)?.toLowerCase();

  if (!text) return null;
  if (text === "yes") return true;
  if (text === "no") return false;

  throw new Error("Invalid Yes/No value.");
}

function normalizeUsername(value: unknown): string | null {
  const text = nullableText(value);

  if (!text) return null;

  const username = text
    .replace(/^@/, "")
    .toLowerCase();

  if (!/^[a-z0-9._]{1,24}$/.test(username)) {
    return null;
  }

  return username;
}

export async function parseRosterWorkbook(
  buffer: Buffer
): Promise<RosterParseResult> {
  const result: RosterParseResult = {
    schemaVersion: ROSTER_SCHEMA_VERSION,
    exportedAt: null,
    creators: [],
    errors: [],
    warnings: [],
  };

  if (
    !Buffer.isBuffer(buffer) ||
    buffer.length === 0 ||
    buffer.length > MAX_ROSTER_FILE_BYTES
  ) {
    result.errors.push({
      row: 0,
      field: "file",
      message: "Invalid file size. Maximum size is 5 MB.",
    });

    return result;
  }

  if (
    buffer.length < 4 ||
    buffer[0] !== 0x50 ||
    buffer[1] !== 0x4b ||
    buffer[2] !== 0x03 ||
    buffer[3] !== 0x04
  ) {
    result.errors.push({
      row: 0,
      field: "file",
      message: "Expected an XLSX workbook.",
    });

    return result;
  }

  try {
    const rows = await readSheet(buffer, "Sheet1");

    if (rows.length < 3) {
      result.errors.push({
        row: 0,
        field: "file",
        message: "Workbook contains no creator records.",
      });

      return result;
    }

    if (rows.length - 2 > MAX_ROSTER_ROWS) {
      result.errors.push({
        row: 0,
        field: "file",
        message: "Workbook exceeds the maximum roster size.",
      });

      return result;
    }

    const exportText = nullableText(rows[0]?.[0]);

    const exportMatch = exportText?.match(
      /^Exported at\s*:\s*(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})$/
    );

    if (exportMatch) {
      const timestamp =
        `${exportMatch[1]}T${exportMatch[2]}Z`;

      const date = new Date(timestamp);

      if (
        Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 19) ===
          timestamp.slice(0, 19)
      ) {
        result.exportedAt = date.toISOString();
      }
    }

    if (!result.exportedAt) {
      result.warnings.push({
        row: 1,
        field: "exportedAt",
        message: "Export timestamp could not be verified.",
      });
    }

    const headers = rows[1].map(normalizeHeader);
    const columnMap = new Map<string, number>();

    headers.forEach((header, index) => {
      if (!header) return;

      if (columnMap.has(header)) {
        result.errors.push({
          row: 2,
          field: header,
          message: "Duplicate column header.",
        });
      } else {
        columnMap.set(header, index);
      }
    });

    for (const header of EXPECTED_HEADERS) {
      if (!columnMap.has(normalizeHeader(header))) {
        result.errors.push({
          row: 2,
          field: header,
          message: "Required column is missing.",
        });
      }
    }

    if (result.errors.length > 0) {
      return result;
    }

    const seenIds = new Set<string>();
    const seenUsernames = new Set<string>();

    for (let index = 2; index < rows.length; index++) {
      const row = rows[index];
      const rowNumber = index + 1;

      if (row.every((cell) => nullableText(cell) === null)) {
        continue;
      }

      const get = (header: string): unknown => {
        const column = columnMap.get(
          normalizeHeader(header)
        );

        return column === undefined
          ? null
          : row[column];
      };

      const text = (header: string) =>
        nullableText(get(header));

      const number = (header: string) => {
        try {
          const value = nullableNumber(get(header));

          if (
            value !== null &&
            header !== "LIVE duration in L30D" &&
            !Number.isSafeInteger(value)
          ) {
            throw new Error("Expected a whole number.");
          }

          return value;
        } catch {
          result.errors.push({
            row: rowNumber,
            field: header,
            message: "Invalid numeric value.",
          });

          return null;
        }
      };

      const boolean = (header: string) => {
        try {
          return nullableBoolean(get(header));
        } catch {
          result.errors.push({
            row: rowNumber,
            field: header,
            message: "Expected Yes or No.",
          });

          return null;
        }
      };

      const rawId = get("Creator ID:");

      const tiktokCreatorId =
        typeof rawId === "string"
          ? rawId.trim()
          : "";

      if (!/^\d{1,30}$/.test(tiktokCreatorId)) {
        result.errors.push({
          row: rowNumber,
          field: "Creator ID:",
          message: "Creator ID must be preserved as text.",
        });

        continue;
      }

           if (seenIds.has(tiktokCreatorId)) {
        result.errors.push({
          row: rowNumber,
          field: "Creator ID:",
          message: "Duplicate creator ID.",
        });

        continue;
      }

      seenIds.add(tiktokCreatorId);

      const username = normalizeUsername(
        get("Creator's username")
      );

      if (!username) {
        result.warnings.push({
          row: rowNumber,
          field: "Creator's username",
          message:
            "Creator skipped due to missing or invalid username. Account may be banned, removed, or unavailable. Review required.",
        });

        continue;
      }

      if (seenUsernames.has(username)) {
        result.errors.push({
          row: rowNumber,
          field: "Creator's username",
          message: "Duplicate creator username.",
        });

        continue;
      }

      seenUsernames.add(username);

      const errorCount = result.errors.length;

      const creator: AgencyRosterCreator = {
        tiktokCreatorId,
        username,

        group: text("Group"),

        managerIdentity: text(
          "Creator Network manager"
        )?.toLowerCase() ?? null,

        invitedBy: text(
          "Invited by"
        )?.toLowerCase() ?? null,

        invitationType: text("Invitation type"),

        graduationStatus: text("Graduation status"),
        tierStatus: text("Tier status"),
        tierLastMonth: number("Tier last month"),

        relationshipStatus: text("Relationship status"),
        subscriptionStatus: text("Subscription status"),
        promotePermission: text("Promote permission"),
        contentType: text("Content type"),

        joinTime: text("Join time"),
        daysSinceJoining: number("Days since joining"),
        lastLive: text("Last LIVE"),

        managementRelationshipDates: text(
          "Management relationship dates"
        ),

        renewedManagementRelationshipDates: text(
          "Renewed management relationship dates"
        ),

        followers: number("Followers"),
        videos: number("Videos"),
        likes: number("Likes"),

        diamondsL30D: number("Diamonds in L30D"),

        validLiveDaysL30D: number(
          "Valid go LIVE days in L30D"
        ),

        liveDurationL30D: number(
          "LIVE duration in L30D"
        ),

        fanClubDiamondsL30D: number(
          "Diamonds from Fan Club in L30D"
        ),

        activeFanClubMembersL30D: number(
          "Active fans from Fan Club in L30D"
        ),

        achievedStarCreator: boolean(
          "Achieved Star Creator"
        ),

        starCreatorDaysThisMonth: number(
          "Star Creator days this month"
        ),
      };

      if (!creator.managerIdentity) {
        result.warnings.push({
          row: rowNumber,
          field: "Creator Network manager",
          message: "No manager assigned in the export.",
        });
      }

      if (result.errors.length === errorCount) {
        result.creators.push(creator);
      }
    }

    if (result.creators.length === 0) {
      result.errors.push({
        row: 0,
        field: "file",
        message: "No valid creator records found.",
      });
    }

    return result;
  } catch {
    result.errors.push({
      row: 0,
      field: "file",
      message: "Unable to read the Excel workbook.",
    });

    return result;
  }
}
