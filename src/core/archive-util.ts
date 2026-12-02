import * as path from "node:path";
import { FsError, fromErrno } from "./errors.js";
import { fs } from "./runtime.js";
import { collect } from "./stream.js";
import type { IO } from "./types.js";

/**
 * Reads an archive file and maps an OS failure to a stable code.
 *
 * @param full - Archive path.
 * @returns Archive bytes.
 */
export async function readArchiveFile(full: string): Promise<Buffer> {
  try {
    return await fs.readFile(full);
  } catch (error: unknown) {
    throw fromErrno(error);
  }
}

/**
 * Filters named archive entries by an optional member list.
 *
 * @param all - All parsed entries.
 * @param members - Requested names, or undefined for all.
 * @returns Selected entries in their original order.
 */
export function selectNamed<T extends { readonly name: string }>(
  all: readonly T[],
  members: readonly string[] | undefined,
): T[] {
  if (members === undefined) return [...all];
  const wanted: Set<string> = new Set<string>(members);
  return all.filter((entry: T) : boolean => wanted.has(entry.name));
}

/**
 * Normalizes an archive member name for ar/cpio extraction.
 *
 * @param name - Raw member name.
 * @returns A safe relative path.
 */
export function safeMemberName(name: string): string {
  const normalized: string = name.replaceAll("\\", "/").replace(/^\/+/, "");
  const parts: string[] = normalized.split("/").filter((part: string) : boolean => part !== "" && part !== ".");
  if (parts.length === 0 || parts.includes("..")) {
    throw new FsError(`Unsafe archive member: "${name}".`, "archive");
  }
  return parts.join("/");
}

/**
 * Normalizes a tar/zip member name, optionally stripping leading components.
 *
 * @param name - Raw member name.
 * @param strip - Leading components to drop.
 * @returns A safe relative path, or undefined when nothing remains.
 */
export function safeMemberPath(name: string, strip: number = 0): string | undefined {
  if (name.includes("\0") || path.isAbsolute(name)) throw new FsError(`Blocked archive path: ${name}`, "archive");
  const parts: string[] = name.split("/").filter((part: string) : boolean => part.length > 0);
  if (parts.includes("..")) throw new FsError(`Blocked archive path: ${name}`, "archive");
  const stripped: string[] = parts.slice(strip);
  return stripped.length === 0 ? undefined : stripped.join(path.sep);
}

/**
 * Reads a tool's inline input or its stdin stream.
 *
 * @param input - Tool input carrying the optional inline text.
 * @param io - Tool IO.
 * @returns Input bytes.
 */
export async function readToolInput(input: { readonly input?: unknown }, io: IO): Promise<Buffer> {
  return io.stdin === undefined
    ? Buffer.from(String(input.input), "utf8")
    : await collect(io.stdin);
}
