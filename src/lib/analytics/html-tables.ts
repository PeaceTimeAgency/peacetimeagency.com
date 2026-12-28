import { parse } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";

type Node = DefaultTreeAdapterMap["node"];
type Element = DefaultTreeAdapterMap["element"];

export const MAX_HTML_BYTES = 10 * 1024 * 1024;

export interface BackstageTable {
  headers: string[];
  rows: string[][];
}

function isElement(node: Node): node is Element {
  return "tagName" in node;
}

function children(node: Node): Node[] {
  return "childNodes" in node ? node.childNodes : [];
}

function ignored(node: Node): boolean {
  return isElement(node) && (
    ["script", "style", "noscript", "template", "iframe", "svg"]
      .includes(node.tagName) ||
    node.attrs.some(a => a.name === "hidden" ||
      (a.name === "aria-hidden" && a.value === "true"))
  );
}

function cleanText(node: Node): string {
  const parts: string[] = [];
  const stack: Node[] = [node];

  while (stack.length) {
    const current = stack.pop()!;
    if (ignored(current)) continue;

    if ("value" in current && current.nodeName === "#text") {
      parts.push(String(current.value));
    }

    const nested = children(current);
    for (let i = nested.length - 1; i >= 0; i--) {
      stack.push(nested[i]);
    }
  }

  return parts.join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function findElements(root: Node, tag: string): Element[] {
  const found: Element[] = [];
  const stack: Node[] = [root];

  while (stack.length) {
    const node = stack.pop()!;
    if (ignored(node)) continue;

    if (isElement(node) && node.tagName === tag) {
      found.push(node);
    }

    const nested = children(node);
    for (let i = nested.length - 1; i >= 0; i--) {
      stack.push(nested[i]);
    }
  }

  return found;
}

export function readBackstageTables(
  html: string
): BackstageTable[] {
  if (
    typeof html !== "string" ||
    !html.trim() ||
    Buffer.byteLength(html, "utf8") > MAX_HTML_BYTES
  ) {
    throw new Error("Invalid or oversized HTML file.");
  }

  const document = parse(html);
  const tables = findElements(document, "table");

  if (tables.length > 100) {
    throw new Error("Too many tables in HTML file.");
  }

  return tables.map(table => {
    const headers: string[] = [];
    const rows: string[][] = [];

    for (const row of findElements(table, "tr")) {
      const cells = children(row).filter(
        (node): node is Element =>
          isElement(node) &&
          ["th", "td"].includes(node.tagName)
      );

      if (!cells.length) continue;

      if (cells.length > 100) {
        throw new Error("Too many table columns.");
      }

      const values = cells.map(cleanText);

      if (cells.every(cell => cell.tagName === "th")) {
        headers.push(...values);
      } else {
        rows.push(values);
      }

      if (rows.length > 2000) {
        throw new Error("Too many table rows.");
      }
    }

    return { headers, rows };
  }).filter(table => table.rows.length > 0);
}


export function readBackstageCreator(html: string): string {
  if (
    typeof html !== "string" ||
    !html.trim() ||
    Buffer.byteLength(html, "utf8") > MAX_HTML_BYTES
  ) {
    throw new Error("Invalid or oversized HTML file.");
  }

  const document = parse(html);
  const titles = findElements(document, "title");

  if (titles.length !== 1) {
    throw new Error("Missing or ambiguous Backstage page title.");
  }

  const title = cleanText(titles[0]);
  const match = title.match(
    /^@?([a-zA-Z0-9._]{1,24})\s*\|\s*LIVE Backstage$/i
  );

  if (!match) {
    throw new Error("Unable to identify Backstage creator.");
  }

  return match[1].toLowerCase();
}

export function assertBackstageCreator(
  html: string,
  expectedUsername: string
): string {
  const expected = expectedUsername
    .trim()
    .replace(/^@/, "")
    .toLowerCase();

  if (!/^[a-z0-9._]{1,24}$/.test(expected)) {
    throw new Error("Invalid expected creator username.");
  }

  const actual = readBackstageCreator(html);

  if (actual !== expected) {
    throw new Error(
      "Uploaded analytics belong to a different creator."
    );
  }

  return actual;
}
