import { parse } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";
import { MAX_HTML_BYTES } from "./html-tables";

type Node = DefaultTreeAdapterMap["node"];
type Element = DefaultTreeAdapterMap["element"];

export interface MonthlyOverviewSections {
  periodStart: string;
  periodEnd: string;
  coreMetrics: string;
  liveAnalytics: string;
  trafficSources: string;
}

function isElement(node: Node): node is Element {
  return "tagName" in node;
}

function children(node: Node): Node[] {
  return "childNodes" in node ? node.childNodes : [];
}

function ignored(node: Node): boolean {
  if (!isElement(node)) return false;

  return [
    "script", "style", "svg", "canvas",
    "iframe", "template", "noscript"
  ].includes(node.tagName) ||
    node.attrs.some(a =>
      a.name === "hidden" ||
      (a.name === "aria-hidden" && a.value === "true")
    );
}

function walk(root: Node): Node[] {
  const result: Node[] = [];
  const stack: Node[] = [root];

  while (stack.length) {
    const node = stack.pop()!;

    if (ignored(node)) continue;

    result.push(node);

    const list = children(node);

    for (let i = list.length - 1; i >= 0; i--) {
      stack.push(list[i]);
    }
  }

  return result;
}

function text(root: Node): string {
  return walk(root)
    .map(node => "value" in node ? node.value : "")
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function findSection(
  root: Node,
  heading: string,
  requiredLabels: string[]
): string {
  const matches = walk(root).filter(node =>
    isElement(node) &&
    node.tagName === "span" &&
    text(node) === heading &&
    !children(node).some(child =>
      isElement(child) && text(child) === heading
    )
  );

  if (matches.length !== 1) {
    throw new Error(`Missing or ambiguous section: ${heading}`);
  }

  let node: Node | null = matches[0];

  for (let depth = 0; depth < 12 && node; depth++) {
    const value = text(node);

    if (value.length > 2500) break;

    if (
      value.startsWith(heading) &&
      requiredLabels.every(label => value.includes(label))
    ) {
      return value;
    }

    node = "parentNode" in node ? node.parentNode : null;
  }

  throw new Error(`Incomplete section: ${heading}`);
}

function isoDate(value: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);

  if (!match) throw new Error("Invalid reporting date.");

  const iso = `${match[3]}-${match[1]}-${match[2]}`;
  const date = new Date(`${iso}T00:00:00Z`);

  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== iso
  ) {
    throw new Error("Invalid reporting date.");
  }

  return iso;
}

export function extractMonthlyOverviewSections(
  html: string
): MonthlyOverviewSections {
  if (
    typeof html !== "string" ||
    !html.trim() ||
    Buffer.byteLength(html, "utf8") > MAX_HTML_BYTES
  ) {
    throw new Error("Invalid HTML upload.");
  }

  const document = parse(html);
  const dates: string[] = [];

  for (const node of walk(document)) {
    if (!isElement(node) || node.tagName !== "input") {
      continue;
    }

    const value = node.attrs.find(
      a => a.name === "value"
    )?.value;

    if (value && /^\d{2}\/\d{2}\/\d{4}$/.test(value)) {
      dates.push(isoDate(value));
    }
  }

  if (dates.length !== 2) {
    throw new Error("Missing or ambiguous reporting dates.");
  }

  const [periodStart, periodEnd] = dates;

  if (
    periodStart > periodEnd ||
    !periodStart.endsWith("-01") ||
    periodStart.slice(0, 7) !== periodEnd.slice(0, 7)
  ) {
    throw new Error("Expected a month-to-date reporting period.");
  }

  const coreMetrics = findSection(
    document,
    "Core metrics",
    [
      "Diamonds",
      "Valid go LIVE days",
      "Avg. watch duration per viewer",
      "LIVE duration",
      "LIVE streams",
      "New followers"
    ]
  );

  const liveAnalytics = findSection(
    document,
    "LIVE analytics",
    [
      "Tap-through rate",
      "Gifting rate",
      "Traffic sources"
    ]
  );

  const trafficSources = findSection(
    document,
    "Traffic sources",
    [
      "LIVE feed",
      "For You feed",
      "Following",
      "Share",
      "Other"
    ]
  );

  return {
    periodStart,
    periodEnd,
    coreMetrics,
    liveAnalytics,
    trafficSources
  };
}
