import "server-only";

import { MAX_HTML_BYTES } from "@/lib/analytics/html-tables";

export class BackstageUploadError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = "BackstageUploadError";
  }
}

export async function readBackstageUpload(
  request: Request
): Promise<string> {
  const contentType =
    request.headers.get("content-type");

  if (contentType !== "application/octet-stream") {
    throw new BackstageUploadError(
      "Invalid upload content type.",
      415
    );
  }

  const encoding =
    request.headers.get("content-encoding");

  if (encoding && encoding !== "identity") {
    throw new BackstageUploadError(
      "Compressed uploads are not supported.",
      415
    );
  }

  const filename =
    request.headers.get("x-backstage-filename") ?? "";

  if (
    filename.length > 255 ||
    !/\.html?$/i.test(filename)
  ) {
    throw new BackstageUploadError(
      "An HTML or HTM report is required.",
      400
    );
  }

  const contentLength =
    request.headers.get("content-length");

  let declaredLength: number | null = null;

  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) {
      throw new BackstageUploadError(
        "Invalid upload length.",
        400
      );
    }

    declaredLength = Number(contentLength);

    if (
      !Number.isSafeInteger(declaredLength) ||
      declaredLength > MAX_HTML_BYTES
    ) {
      throw new BackstageUploadError(
        "Backstage report exceeds 10 MB.",
        413
      );
    }

    if (declaredLength === 0) {
      throw new BackstageUploadError(
        "No Backstage report provided.",
        400
      );
    }
  }

  if (!request.body) {
    throw new BackstageUploadError(
      "No Backstage report provided.",
      400
    );
  }

  const reader = request.body.getReader();
  const chunks: Buffer[] = [];

  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      total += value.byteLength;

      if (total > MAX_HTML_BYTES) {
        await reader.cancel().catch(() => {});

        throw new BackstageUploadError(
          "Backstage report exceeds 10 MB.",
          413
        );
      }

      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }

  if (
    declaredLength !== null &&
    declaredLength !== total
  ) {
    throw new BackstageUploadError(
      "Upload length mismatch.",
      400
    );
  }

  if (total === 0) {
    throw new BackstageUploadError(
      "No Backstage report provided.",
      400
    );
  }

  let html: string;

  try {
    html = new TextDecoder(
      "utf-8",
      { fatal: true }
    ).decode(Buffer.concat(chunks, total));
  } catch {
    throw new BackstageUploadError(
      "Report must use UTF-8 encoding.",
      400
    );
  }

  if (!html.trim() || html.includes("\u0000")) {
    throw new BackstageUploadError(
      "Invalid HTML report.",
      400
    );
  }

  return html;
}
