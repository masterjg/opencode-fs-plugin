import { constants as fsConstants } from "node:fs";
import { fs } from "./runtime.js";
import type { FileHandle } from "node:fs/promises";
import { TextDecoder } from "node:util";
import type { Stats } from "node:fs";
import { ENV_NAME, resolveCommandEnvVars } from "./env.js";
import { FsError, errorMessage, fromErrno, isMissing } from "./errors.js";
import { mapLimit } from "./parallel.js";

/** Largest configured env file the plugin reads, in bytes. */
export const MAX_ENV_FILE_BYTES: number = 1024 * 1024;

/** Escape sequences accepted inside a double-quoted value. */
const DOUBLE_QUOTE_ESCAPES: Readonly<Record<string, string>> = {
  n: "\n",
  r: "\r",
  t: "\t",
  "\\": "\\",
  '"': '"',
};

/** A configured env file with the original index in the `commandEnvFiles` array. */
export interface EnvFileSource {
  /** Absolute resolved path. */
  readonly path: string;
  /** Zero-based position in the configured array, retained across deduplication. */
  readonly index: number;
}

/** The subset of `FileHandle` needed for a bounded read. */
export interface EnvFileReader {
  read(
    buffer: Buffer,
    offset: number,
    length: number,
    position: number,
  ): Promise<{ bytesRead: number }>;
}

/**
 * Read at most `maxBytes + 1` bytes, so a file that grows after `fstat`, or a
 * pseudo-file that reports a zero size, cannot make the read unbounded. One
 * extra byte distinguishes "exactly at the cap" from "over it".
 *
 * @param handle - Reader positioned at the start of the file.
 * @param maxBytes - Largest allowed configured size.
 * @param label - File name used in the cap error.
 * @returns
 */
export async function readEnvFileBytes(
  handle: EnvFileReader,
  maxBytes: number,
  label: string,
): Promise<Buffer> {
  const buffer: Buffer<ArrayBuffer> = Buffer.allocUnsafe(maxBytes + 1);
  let total: number = 0;
  while (total < buffer.length) {
    const { bytesRead }: { bytesRead: number; } = await handle.read(
      buffer,
      total,
      buffer.length - total,
      total,
    );
    if (bytesRead === 0) break;
    total += bytesRead;
  }
  if (total > maxBytes) {
    throw new FsError(`${label}: env file exceeds ${String(maxBytes)} bytes.`, "invalid");
  }
  return buffer.subarray(0, total);
}

/**
 * Builds a line-numbered invalid-value error without echoing the input.
 *
 * @param label - Source name prefixed to the message.
 * @param line - Offending line position.
 * @param detail - Non-sensitive reason text.
 * @returns The error to throw.
 */
function invalidLine(label: string, line: number, detail: string): FsError {
  return new FsError(`${label}: line ${String(line)}: ${detail}`, "invalid");
}

/** A quoted value may be followed only by whitespace and an optional comment.
 *
 * @param at - Source label and line of the quoted value.
 * @param tail - Characters after the closing quote.
 * @returns Nothing; throws on non-comment trailing text.
 */
const assertTrailing = (at: { readonly label: string; readonly line: number }, tail: string): void => {
  const rest: string = tail.trimStart();
  if (rest.length > 0 && !rest.startsWith("#")) throw invalidLine(at.label, at.line, "unexpected characters after a quoted value.");
};

/**
 * Reads a single-quoted value up to the next single quote.
 *
 * @param label - Name of the configured source.
 * @param line - Line holding the single-quoted value.
 * @param raw - Value text beginning with the opening quote.
 * @returns The unquoted value.
 */
function parseSingleQuoted(label: string, line: number, raw: string): string {
  const close: number = raw.indexOf("'", 1);
  if (close < 0) throw invalidLine(label, line, "unterminated single-quoted value.");
  assertTrailing({ label, line }, raw.slice(close + 1));
  return raw.slice(1, close);
}

/**
 * Reads a double-quoted value, applying the supported escape sequences.
 *
 * @param label - Description shown when decoding fails.
 * @param line - Position of the double-quoted line.
 * @param raw - Value text beginning with the opening quote.
 * @returns The unescaped value.
 */
const parseDoubleQuoted = (label: string, line: number, raw: string): string => {
  let rest: string = raw.slice(1);
  let value: string = "";
  while (rest.length > 0) {
    const char: string = rest.charAt(0);
    if (char === '"') {
      assertTrailing({ label, line }, rest.slice(1));
      return value;
    }
    if (char !== "\\") {
      value += char;
      rest = rest.slice(1);
      continue;
    }
    const escape: string = rest.charAt(1);
    const mapped: string | undefined = escape === "" ? undefined : DOUBLE_QUOTE_ESCAPES[escape];
    // The escape itself is never echoed: it may be part of a secret value.
    if (mapped === undefined) throw invalidLine(label, line, "unsupported escape sequence in a double-quoted value.");
    value += mapped;
    rest = rest.slice(2);
  }
  throw invalidLine(label, line, "unterminated double-quoted value.");
};

/**
 * An unquoted value ends at `#` when the `#` starts the value or follows
 * whitespace; otherwise `#` is literal. Surrounding whitespace is trimmed.
 *
 * @param raw - Unquoted value text.
 * @returns The trimmed value before any comment.
 */
function parseUnquoted(raw: string): string {
  let end: number = raw.length;
  for (let index: number = 0; index < raw.length; index++) {
    if (raw[index] !== "#") continue;
    if (index === 0 || /\s/.test(raw.charAt(index - 1))) {
      end = index;
      break;
    }
  }
  return raw.slice(0, end).trimEnd();
}

/**
 * Dispatches a value to its single-quoted, double-quoted, or bare parser.
 *
 * @param label - Origin identifier for errors.
 * @param line - Source line offset of this value.
 * @param raw - Value text after the equals sign.
 * @returns The parsed value.
 */
function parseValue(label: string, line: number, raw: string): string {
  if (raw.startsWith("'")) return parseSingleQuoted(label, line, raw);
  if (raw.startsWith('"')) return parseDoubleQuoted(label, line, raw);
  return parseUnquoted(raw);
}

/**
 * Removes an optional leading `export` keyword from a `.env` line.
 *
 * @param body - Trimmed line body.
 * @param label - Configuration file description.
 * @param line - One-based line index for errors.
 * @returns The body without an `export` prefix.
 */
function stripExport(body: string, label: string, line: number): string {
  // Accept the common `export KEY=VALUE` form; it is still plain text, not a
  // shell command.
  if (!body.startsWith("export") || (body.length !== 6 && !/\s/.test(body.charAt(6)))) {
    return body;
  }
  const rest: string = body.slice(6).trimStart();
  if (rest.length === 0 || rest.startsWith("#")) throw invalidLine(label, line, "expected KEY=VALUE after export.");
  return rest;
}

/**
 * Parse one `.env` line. Returns `undefined` for a blank or comment line.
 * Malformed input fails with a line number but never echoes the line, the
 * key when invalid, or the value: a configured file may hold credentials.
 *
 * @param label - Label used by the shared env validator.
 * @param line - Physical line being parsed.
 * @param text - Untrimmed source line.
 * @returns The key/value pair, or undefined for a blank or comment line.
 */
function parseLine(label: string, line: number, text: string): [string, string] | undefined {
  const trimmed: string = text.trimStart();
  if (trimmed.length === 0 || trimmed.startsWith("#")) return undefined;
  const body: string = stripExport(trimmed, label, line);
  const equals: number = body.indexOf("=");
  if (equals < 0) throw invalidLine(label, line, "expected KEY=VALUE.");
  const name: string = body.slice(0, equals).trim();
  if (!ENV_NAME.test(name)) throw invalidLine(label, line, "invalid environment variable name.");
  const value: string = parseValue(label, line, body.slice(equals + 1).trimStart());
  if (value.includes("\0")) throw invalidLine(label, line, `${name} must not contain NUL bytes.`);
  return [name, value];
}

/**
 * Parse `.env` text into environment entries. This is a data format, never a
 * shell: there is no sourcing, command substitution, or variable expansion.
 * Later duplicate keys win within one file. The shared environment validator
 * applies the same name/value rules as `commandEnvVars`, including refusing
 * `PATH` and `TMPDIR`.
 *
 * @param text - Whole `.env` file text.
 * @param label - Name of the file being parsed.
 * @returns The validated environment entries.
 */
export function parseEnvFile(text: string, label: string): Record<string, string> {
  const entries: Map<string, string> = new Map<string, string>();
  const indexed: Iterable<[number, string]> = text.split("\n").entries();
  for (const [index, raw] of indexed) {
    const line: string = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    const parsed: [string, string] | undefined = parseLine(label, index + 1, line);
    if (parsed !== undefined) entries.set(parsed[0], parsed[1]);
  }
  return resolveCommandEnvVars(Object.fromEntries(entries), label);
}

/**
 * Validate an opened env file and decode its bounded content as UTF-8.
 *
 * @param handle - Open env-file handle.
 * @param label - Display name for decode errors.
 * @returns The decoded file text.
 */
async function readEnvText(handle: FileHandle, label: string): Promise<string> {
  const stats: Stats = await handle.stat();
  if (!stats.isFile()) throw new FsError(`${label}: env file is not a regular file.`, "not-file");
  if (stats.size > MAX_ENV_FILE_BYTES) throw new FsError(`${label}: env file exceeds ${String(MAX_ENV_FILE_BYTES)} bytes.`, "invalid");
  const data: Buffer = await readEnvFileBytes(handle, MAX_ENV_FILE_BYTES, label);
  try {
    // Fatal decoding rejects arbitrary binary instead of silently replacing
    // bytes, and the decoder drops a leading UTF-8 BOM.
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    throw new FsError(`${label}: env file is not valid UTF-8.`, "invalid");
  }
}

/**
 * Read one configured env file. The configured path is resolved first so a
 * configuration symlink is trusted at its real target, then the final
 * component is opened no-follow and non-blocking. A link swapped in after
 * resolution fails instead of being followed; a directory, FIFO, device, or
 * socket is refused without blocking. A parent directory swapped after
 * resolution remains a TOCTOU gap on the same order as the rest of the
 * sandbox. The plugin reads this file itself, outside the child sandbox, and
 * adds no read rule for it to the procage policy. This host-side read is not
 * bounded by the command timeout and is not cancelled by an abort.
 *
 * @param file - Configured env-file path.
 * @param label - Source name for open and parse failures.
 * @returns The parsed environment entries.
 */
export async function loadEnvFile(file: string, label: string): Promise<Record<string, string>> {
  const real: string = await fs.realpath(file).catch((error: unknown): never => {
    if (isMissing(error)) throw new FsError(`${label}: env file not found.`, "not-found");
    throw new FsError(`${label}: cannot resolve env file: ${errorMessage(error)}`, "access");
  });
  const handle: FileHandle = await fs.open(real, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW | fsConstants.O_NONBLOCK).catch((error: unknown): never => {
    // The path resolved a moment ago, so this is a concurrent unlink/rename;
    // it cannot be produced deterministically.
    if (isMissing(error)) throw new FsError(`${label}: env file disappeared while opening.`, "not-found");
    throw new FsError(`${label}: cannot open env file: ${errorMessage(error)}`, "access");
  });
  try {
    return parseEnvFile(await readEnvText(handle, label), label);
  } finally {
    await handle.close();
  }
}

type EnvFileResult =
  | { readonly ok: true; readonly entries: Record<string, string> }
  | { readonly ok: false; readonly error: FsError };

/**
 * Read configured env files in bounded parallel and merge them in configured
 * order: a later file overrides an earlier one. Results keep configured order,
 * so the first configured file's error is the one reported even when another
 * file failed first, and each label keeps the original option index. An abort
 * stops scheduling new reads.
 *
 * @param files - Configured sources in merge order.
 * @param concurrency - Maximum simultaneous reads.
 * @param signal - Optional cancellation for pending reads.
 * @returns The merged entries, or the first configured error.
 */
export async function loadEnvFiles(
  files: readonly EnvFileSource[],
  concurrency: number,
  signal?: AbortSignal,
): Promise<Record<string, string>> {
  const results: EnvFileResult[] = await mapLimit(
    files,
    concurrency,
    async (source: EnvFileSource): Promise<EnvFileResult> => {
      const label: string = `commandEnvFiles[${String(source.index)}] ("${source.path}")`;
      try {
        return { ok: true, entries: await loadEnvFile(source.path, label) };
      } catch (error: unknown) {
        return {
          ok: false,
          error: error instanceof FsError ? error : fromErrno(error, "access"),
        };
      }
    },
    signal,
  );

  const merged: Map<string, string> = new Map<string, string>();
  for (const result of results) {
    if (!result.ok) throw (result as { readonly error: FsError }).error;
    const resultEntries: [string, string][] = Object.entries(result.entries);
    for (const [name, value] of resultEntries) merged.set(name, value);
  }
  return Object.fromEntries(merged);
}
