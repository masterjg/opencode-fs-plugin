import * as path from "node:path";
import { errnoCode, fromErrno, type FsErrorCode, isMissing } from "./errors.js";
import { NUMBER_183, NUMBER_24, ONE, SIXTY, THOUSAND, TWO, ZERO } from "./numbers.js";
import { createLimiter } from "./parallel.js";
import type { DeepReadonly } from "./readonly.js";
import { formatMode } from "./mode.js";
import { fs } from "./runtime.js";
import { NO_VALUE } from "./absent.js";
import type { RunContext } from "./types.js";
import { walkDir } from "./traversal/walk.js";

/** Stats for a path in the runtime filesystem. */
export type FileStats = Awaited<ReturnType<typeof fs.lstat>>;

/** Target resolved by a followed sandbox lookup. */
export type FollowedTarget = Awaited<ReturnType<RunContext["sandbox"]["resolveFollow"]>>;

export interface WalkEntry {
  readonly name: string;
  readonly path: string;
  readonly stats: Awaited<ReturnType<typeof fs.lstat>>;
}

export interface WalkOptions {
  /** Parallel entry stats per directory. Default: 1 (sequential). */
  readonly concurrency?: number;
  readonly followSymlinks?: boolean;
  readonly includeHidden?: boolean;
  readonly maxDepth?: number;
  readonly recursive?: boolean;
  readonly signal?: AbortSignal;
}

/**
 * Runs one filesystem syscall and maps a failure to a stable error code.
 *
 * @param run - Syscall to run.
 * @param fallback - Code for an unmapped errno.
 * @returns The syscall result.
 */
export const syscall = async function syscall<T>(run: () => Promise<T>, fallback: FsErrorCode = "io"): Promise<T> {
  return await Promise.resolve().then(run).catch((error: unknown): never => {
    throw fromErrno(error, fallback);
  });
};

/**
 * Stats a path without following a final symlink, or returns `undefined` when
 * it is missing.
 *
 * @param target - Path to inspect.
 * @returns Stats or `undefined`.
 */
export const optionalLstat = async function optionalLstat(target: string): Promise<FileStats | undefined> {
  try {
    return await fs.lstat(target);
  } catch (error: unknown) {
    if (!isMissing(error)) {throw fromErrno(error, "access");}
    return NO_VALUE;
  }
};

/**
 * Collect a tree with directory stats and subtree recursion running
 * concurrently. Syscalls share one limit, and results keep depth-first order.
 *
 * @param root -
 * @param options -
 * @returns
 */
export const walkAll = async function walkAll(root: string, options: DeepReadonly<WalkOptions> = {}): Promise<WalkEntry[]> {
  const maxDepth: number = options.maxDepth ?? ((options.recursive ?? true) ? Infinity : ZERO);
  const gate: <T>(fn: () => Promise<T>) => Promise<T> = createLimiter(Math.max(ONE, options.concurrency ?? ONE));
  return await walkDir(
    root,
    ZERO,
    maxDepth,
    options,
    gate,
  );
};
/**
 * Converts a number or bigint to a number.
 *
 * @param value -
 * @returns
 */
export const num = function num(value: number | bigint): number {
  return typeof value === "bigint" ? Number(value) : value;
};
/**
 * Formats a timestamp in ls-style date form.
 *
 * @param date -
 * @param now -
 * @returns
 */
export const formatDate = function formatDate(date: DeepReadonly<Date>, now: DeepReadonly<Date> = new Date()): string {
  const month: string = date.toLocaleString("en-US", { month: "short" });
  const day: string = String(date.getDate()).padStart(TWO, " ");
  const sixMonths: number = NUMBER_183 * NUMBER_24 * SIXTY * SIXTY * THOUSAND;
  const recent: boolean = Math.abs(now.getTime() - date.getTime()) < sixMonths;
  const time: string = recent
    ? `${String(date.getHours()).padStart(TWO, "0")}:${String(date.getMinutes()).padStart(TWO, "0")}`
    : String(date.getFullYear());
  return `${month} ${day} ${recent ? time : ` ${time}`}`;
};

/** Stats predicates that name a file type, in reporting order. */
type StatKind =
  | "isDirectory"
  | "isSymbolicLink"
  | "isFile"
  | "isFIFO"
  | "isSocket"
  | "isCharacterDevice"
  | "isBlockDevice";

const STAT_KINDS: readonly StatKind[] = ["isDirectory", "isSymbolicLink", "isFile", "isFIFO", "isSocket", "isCharacterDevice", "isBlockDevice"];
const STAT_NAMES: readonly string[] = ["directory", "symbolic link", "regular file", "fifo", "socket", "character special file", "block special file"];

/**
 * Returns the ls-style type name for file stats.
 *
 * @param stats -
 * @returns
 */
export const typeName = function typeName(stats: DeepReadonly<Awaited<ReturnType<typeof fs.lstat>>>): string {
  for (const [index, kind] of STAT_KINDS.entries()) {
    if (stats[kind]()) {return String(STAT_NAMES[index]);}
  }
  return "unknown";
};

/**
 * Returns the ls-style permission string.
 *
 * @param stats -
 * @returns
 */
export const modeString = function modeString(stats: DeepReadonly<Awaited<ReturnType<typeof fs.lstat>>>): string {
  return formatMode(num(stats.mode));
};

/**
 * Reports whether a path stays within a parent.
 *
 * @param parent -
 * @param child -
 * @returns
 */
export const isSubpath = function isSubpath(parent: string, child: string): boolean {
  const rel: string = path.relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
};

/**
 * Reports whether an error is EEXIST.
 *
 * @param error -
 * @returns
 */
export const isExists = function isExists(error: unknown): boolean {
  return errnoCode(error) === "EEXIST";
};
