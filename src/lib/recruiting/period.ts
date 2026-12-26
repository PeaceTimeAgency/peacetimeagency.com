export function validateRecruitingPeriod(
  start: string,
  end: string
) {
  function validDate(value: string) {
    if (
      typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      return false;
    }

    const date = new Date(`${value}T00:00:00Z`);

    return (
      Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }

  if (!validDate(start) || !validDate(end)) {
    throw new Error("Invalid reporting dates.");
  }

  if (start > end) {
    throw new Error("Invalid reporting period.");
  }

  const days =
    (Date.parse(end) - Date.parse(start)) / 86400000;

  if (days > 365) {
    throw new Error("Reporting period exceeds one year.");
  }

  return {
    start,
    end,
    key: `${start}:${end}`,
  };
}
