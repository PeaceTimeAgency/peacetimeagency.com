import "server-only";

import { MAX_ROSTER_FILE_BYTES } from "./types";

const MAX_UNCOMPRESSED_BYTES = 25 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 250;

export function validateRosterUpload(
  filename: string,
  buffer: Buffer
): void {
  if (
    typeof filename !== "string" ||
    !filename.toLowerCase().endsWith(".xlsx")
  ) {
    throw new Error("Only XLSX spreadsheets are accepted.");
  }

  if (
    !Buffer.isBuffer(buffer) ||
    buffer.length < 22 ||
    buffer.length > MAX_ROSTER_FILE_BYTES
  ) {
    throw new Error("Invalid spreadsheet size.");
  }

  if (buffer.readUInt32LE(0) !== 0x04034b50) {
    throw new Error("Invalid XLSX file signature.");
  }

  // Locate the ZIP end-of-central-directory record.
  let end = -1;

  const minimum = Math.max(
    0,
    buffer.length - 65557
  );

  for (
    let offset = buffer.length - 22;
    offset >= minimum;
    offset--
  ) {
    if (
      buffer.readUInt32LE(offset) === 0x06054b50 &&
      offset + 22 +
        buffer.readUInt16LE(offset + 20) ===
        buffer.length
    ) {
      end = offset;
      break;
    }
  }

  if (end === -1) {
    throw new Error("Invalid spreadsheet archive.");
  }

  const disk = buffer.readUInt16LE(end + 4);
  const directoryDisk = buffer.readUInt16LE(end + 6);
  const diskEntries = buffer.readUInt16LE(end + 8);
  const entries = buffer.readUInt16LE(end + 10);
  const directorySize = buffer.readUInt32LE(end + 12);
  const directoryOffset = buffer.readUInt32LE(end + 16);

  if (
    disk !== 0 ||
    directoryDisk !== 0 ||
    diskEntries !== entries ||
    entries === 0 ||
    entries > MAX_ZIP_ENTRIES ||
    directoryOffset + directorySize !== end
  ) {
    throw new Error("Unsupported spreadsheet archive.");
  }

  let position = directoryOffset;
  let totalUncompressed = 0;

  const names = new Set<string>();

  for (let index = 0; index < entries; index++) {
    if (
      position + 46 > end ||
      buffer.readUInt32LE(position) !== 0x02014b50
    ) {
      throw new Error("Invalid archive directory.");
    }

    const flags = buffer.readUInt16LE(position + 8);
    const method = buffer.readUInt16LE(position + 10);

    const compressed =
      buffer.readUInt32LE(position + 20);

    const uncompressed =
      buffer.readUInt32LE(position + 24);

    const nameLength =
      buffer.readUInt16LE(position + 28);

    const extraLength =
      buffer.readUInt16LE(position + 30);

    const commentLength =
      buffer.readUInt16LE(position + 32);

    const localOffset =
      buffer.readUInt32LE(position + 42);

    const next =
      position + 46 +
      nameLength +
      extraLength +
      commentLength;

    if (
      next > end ||
      nameLength === 0 ||
      (flags & 1) !== 0 ||
      (method !== 0 && method !== 8) ||
      compressed === 0xffffffff ||
      uncompressed === 0xffffffff ||
      localOffset + 30 > directoryOffset
    ) {
      throw new Error("Unsupported archive entry.");
    }

    const name = buffer
      .subarray(
        position + 46,
        position + 46 + nameLength
      )
      .toString("utf8");

    if (
      name.includes("\\") ||
      name.includes("\0") ||
      name.startsWith("/") ||
      name.includes(":") ||
      name.split("/").includes("..") ||
      names.has(name)
    ) {
      throw new Error("Invalid archive entry name.");
    }

    names.add(name);

    totalUncompressed += uncompressed;

    if (
      totalUncompressed > MAX_UNCOMPRESSED_BYTES
    ) {
      throw new Error(
        "Spreadsheet exceeds expanded size limit."
      );
    }

    position = next;
  }

  if (
    position !== end ||
    !names.has("[Content_Types].xml") ||
    !names.has("xl/workbook.xml")
  ) {
    throw new Error("Invalid XLSX workbook structure.");
  }
}
