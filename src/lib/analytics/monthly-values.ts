export type MonthlyValueKind =
  "count" | "duration" | "percentage";

export interface ParsedMonthlyValue {
  value: number | null;
  displayValue: string | null;
  approximate: boolean;
}

export function parseMonthlyValue(
  raw: string,
  kind: MonthlyValueKind
): ParsedMonthlyValue {
  const displayValue = raw.trim().replace(/\s+/g, " ");

  if (/^(?:--|—|-|N\/A)?$/i.test(displayValue)) {
    return {
      value: null,
      displayValue: displayValue || null,
      approximate: false
    };
  }

  let value: number;
  let approximate = false;

  if (kind === "count") {
    const match = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s*([KMB])?$/i
      .exec(displayValue);

    if (!match || (match[2] && !match[3])) {
      throw new Error("Invalid monthly count.");
    }

    const suffix = match[3]?.toUpperCase();

    const multiplier =
      suffix === "K" ? 1000 :
      suffix === "M" ? 1000000 :
      suffix === "B" ? 1000000000 : 1;

    const numeric = Number(
      match[1].replace(/,/g, "") +
      (match[2] ? "." + match[2] : "")
    );

    value = Math.round(numeric * multiplier);
    approximate = Boolean(suffix);

    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error("Invalid monthly count.");
    }

  } else if (kind === "duration") {
    if (displayValue === "0") {
      value = 0;
    } else {
      const match =
        /^(?:(\d+)\s*h\s*)?(?:(\d+)\s*m\s*)?(?:(\d+)\s*s)?$/i
          .exec(displayValue);

      if (!match || !match.slice(1).some(Boolean)) {
        throw new Error("Invalid monthly duration.");
      }

      value =
        Number(match[1] || 0) * 3600 +
        Number(match[2] || 0) * 60 +
        Number(match[3] || 0);

      if (!Number.isSafeInteger(value) || value < 0) {
        throw new Error("Invalid monthly duration.");
      }
    }

  } else {
    if (!/^\d+(?:\.\d+)?%$/.test(displayValue)) {
      throw new Error("Invalid monthly percentage.");
    }

    value = Number(displayValue.slice(0, -1));

    if (!Number.isFinite(value) || value < 0 || value > 100) {
      throw new Error("Monthly percentage out of range.");
    }
  }

  return {
    value,
    displayValue,
    approximate
  };
}

export function parseMonthlyChange(
  raw: string
): number | null {
  const value = raw.trim();

  if (/^[+-]?∞%$/.test(value)) {
    return null;
  }

  if (/^(?:--|—|-|N\/A)?$/i.test(value)) {
    return null;
  }

  if (!/^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?%$/.test(value)) {
    throw new Error("Invalid monthly percentage change.");
  }

  const result = Number(value.slice(0, -1).replace(/,/g, ""));

  if (!Number.isFinite(result)) {
    throw new Error("Invalid monthly percentage change.");
  }

  return result;
}
