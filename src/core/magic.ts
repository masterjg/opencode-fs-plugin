export interface FileType {
  readonly description: string;
  readonly mime: string;
}

const MAGIC: readonly (readonly [readonly number[], FileType])[] = [
  [[0x7f, 0x45, 0x4c, 0x46], { description: "ELF executable", mime: "application/x-elf" }],
  [[0x89, 0x50, 0x4e, 0x47], { description: "PNG image data", mime: "image/png" }],
  [[0xff, 0xd8, 0xff], { description: "JPEG image data", mime: "image/jpeg" }],
  [[0x47, 0x49, 0x46, 0x38], { description: "GIF image data", mime: "image/gif" }],
  [[0x25, 0x50, 0x44, 0x46, 0x2d], { description: "PDF document", mime: "application/pdf" }],
  [[0x1f, 0x8b], { description: "gzip compressed data", mime: "application/gzip" }],
  [[0x42, 0x5a, 0x68], { description: "bzip2 compressed data", mime: "application/x-bzip2" }],
  [[0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00], { description: "XZ compressed data", mime: "application/x-xz" }],
  [[0x28, 0xb5, 0x2f, 0xfd], { description: "Zstandard compressed data", mime: "application/zstd" }],
  [[0x50, 0x4b, 0x03, 0x04], { description: "Zip archive data", mime: "application/zip" }],
  [[0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c], { description: "7-zip archive data", mime: "application/x-7z-compressed" }],
  [[0x52, 0x61, 0x72, 0x21], { description: "RAR archive data", mime: "application/vnd.rar" }],
  [[0x53, 0x51, 0x4c, 0x69, 0x74, 0x65, 0x20, 0x66, 0x6f, 0x72, 0x6d, 0x61, 0x74, 0x20, 0x33, 0x00], { description: "SQLite 3 database", mime: "application/vnd.sqlite3" }],
  [[0x00, 0x61, 0x73, 0x6d], { description: "WebAssembly binary module", mime: "application/wasm" }],
  [[0x30, 0x37, 0x30, 0x37, 0x30, 0x31], { description: "ASCII cpio archive", mime: "application/x-cpio" }],
  [[0x21, 0x3c, 0x61, 0x72, 0x63, 0x68, 0x3e, 0x0a], { description: "current ar archive", mime: "application/x-ar" }],
  [[0x4d, 0x5a], { description: "PE executable", mime: "application/vnd.microsoft.portable-executable" }],
];

/**
 * Matches the fixed magic-byte table.
 *
 * @param data -
 * @returns
 */
function matchMagic(data: Buffer): FileType | undefined {
  for (const [bytes, type] of MAGIC) {
    if (data.length >= bytes.length && bytes.every((byte: number, index: number) : boolean => data[index] === byte)) {
      return type;
    }
  }
  return undefined;
}

/**
 * Matches the POSIX tar header magic at offset 257.
 *
 * @param data -
 * @returns
 */
function matchTar(data: Buffer): FileType | undefined {
  return data.length >= 262 && data.subarray(257, 262).toString("latin1") === "ustar"
    ? { description: "POSIX tar archive", mime: "application/x-tar" }
    : undefined;
}

/**
 * Classifies NUL-free, valid UTF-8 content as ASCII or UTF-8 text.
 *
 * @param data -
 * @returns
 */
function matchText(data: Buffer): FileType {
  if (data.includes(0)) return { description: "data", mime: "application/octet-stream" };
  const text: string = data.toString("utf8");
  if (text.includes("\uFFFD")) return { description: "data", mime: "application/octet-stream" };
  const ascii: boolean = data.every((byte: number) : boolean => byte < 0x80);
  return ascii
    ? { description: "ASCII text", mime: "text/plain" }
    : { description: "UTF-8 Unicode text", mime: "text/plain; charset=utf-8" };
}

/**
 * Detects a file type from magic bytes.
 *
 * @param data -
 * @returns
 */
export function detectFileType(data: Buffer): FileType {
  if (data.length === 0) return { description: "empty", mime: "inode/x-empty" };
  const magic: FileType | undefined = matchMagic(data);
  if (magic !== undefined) return magic;
  const tar: FileType | undefined = matchTar(data);
  if (tar !== undefined) return tar;
  return matchText(data);
}
