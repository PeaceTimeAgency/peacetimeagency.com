import { parse } from "parse5";
import type { DefaultTreeAdapterMap } from "parse5";
import { MAX_HTML_BYTES } from "./html-tables";

type Node = DefaultTreeAdapterMap["node"];
type Element = DefaultTreeAdapterMap["element"];

function isElement(node: Node): node is Element {
  return "tagName" in node;
}

function attr(node: Node, name: string): string | undefined {
  return isElement(node)
    ? node.attrs.find(a => a.name === name)?.value
    : undefined;
}

function walk(root: Node): Node[] {
  const result: Node[] = [];
  const stack: Node[] = [root];

  while (stack.length) {
    const node = stack.pop()!;

    if (
      isElement(node) &&
      (
        [
          "script", "style", "svg", "canvas",
          "iframe", "template", "noscript"
        ].includes(node.tagName) ||
        attr(node, "hidden") !== undefined ||
        attr(node, "aria-hidden") === "true"
      )
    ) {
      continue;
    }

    result.push(node);

    const children =
      "childNodes" in node ? node.childNodes : [];

    for (let i = children.length - 1; i >= 0; i--) {
      stack.push(children[i]);
    }
  }

  return result;
}

export interface BackstageReportSettings {
  sourceTimeZone: "UTC";
  matchOnly: false;
  verifiedFilters: number;
}

export function assertBackstageReportSettings(
  html: string
): BackstageReportSettings {
  if (
    typeof html !== "string" ||
    !html.trim() ||
    Buffer.byteLength(html, "utf8") > MAX_HTML_BYTES
  ) {
    throw new Error("Invalid HTML upload.");
  }

  const document = parse(html);
  const nodes = walk(document);

  const zones = new Set(
    nodes
      .filter(node => node.nodeName === "#text")
      .map(node =>
        "value" in node ? node.value.trim() : ""
      )
      .filter(value =>
        /^\(?UTC[+-]\d{2}:\d{2}\)?$/.test(value)
      )
      .map(value => value.replace(/[()]/g, ""))
  );

  if (
    zones.size !== 1 ||
    !zones.has("UTC+00:00")
  ) {
    throw new Error(
      "Backstage reporting timezone must be UTC+00:00."
    );
  }

  const labels = nodes.filter(node =>
    node.nodeName === "#text" &&
    "value" in node &&
    node.value.trim() === "Display match data only"
  );

  if (labels.length !== 4) {
    throw new Error(
      "Missing or unexpected Backstage match filters."
    );
  }

  const verified = new Set<Node>();

  for (const label of labels) {
    let parent: Node | null =
      "parentNode" in label ? label.parentNode : null;

    let control: Node | undefined;

    for (
      let depth = 0;
      depth < 6 && parent;
      depth++
    ) {
      const controls = walk(parent).filter(node =>
        isElement(node) &&
        node.tagName === "input" &&
        attr(node, "type") === "checkbox"
      );

      if (controls.length > 1) {
        throw new Error("Ambiguous Backstage match filter.");
      }

      if (controls.length === 1) {
        control = controls[0];
        break;
      }

      parent =
        "parentNode" in parent
          ? parent.parentNode
          : null;
    }

    if (!control || verified.has(control)) {
      throw new Error(
        "Unable to verify Backstage match filter."
      );
    }

    if (
      attr(control, "aria-checked") !== "false" ||
      attr(control, "checked") !== undefined
    ) {
      throw new Error(
        "Turn off Display match data only before exporting."
      );
    }

    verified.add(control);
  }

  return {
    sourceTimeZone: "UTC",
    matchOnly: false,
    verifiedFilters: verified.size
  };
}
