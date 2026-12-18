import * as path from "node:path";
import { fromErrno, FsError, isMissing } from "./errors.js";
import { optionalLstat, syscall } from "./fsutil.js";
import type { Dirent } from "node:fs";
import { fs } from "./runtime.js";
import { ZERO } from "./numbers.js";

/**
 * Runs one stats syscall and maps a missing target to a stable code.
 *
 * @param call - Stats call.
 * @param full - Canonical path.
 * @param label - Original requested path.
 * @returns Stats.
 */
export const readStats = async function readStats<T>(call: (target: string) => Promise<T>, full: string, label: string): Promise<T> {
  try {
    return await call(full);
  } catch (error: unknown) {
    if (isMissing(error)) {throw new FsError(`Not found: "${label}"`, "not-found");}
    throw fromErrno(error, "access");
  }
};

/**
 * Reports whether a path exists without following symlinks.
 *
 * @param full - Absolute path.
 * @returns True when the path exists.
 */
export const exists = async function exists(full: string): Promise<boolean> {
  return typeof (await optionalLstat(full)) !== "undefined";
};

/**
 * Boundary directory used for the external_directory permission.
 *
 * @param full - Absolute path.
 * @param kind - Entry kind.
 * @returns Boundary directory.
 */
export const boundaryFor = function boundaryFor(full: string, kind: "file" | "directory"): string {
  return kind === "directory" ? full : path.dirname(full);
};

/**
 * Stats a path without following its final symlink.
 *
 * @param full - Absolute path.
 * @param label - Requested path for errors.
 * @returns Entry stats.
 */
export const lstatPath = async function lstatPath(full: string, label: string = full): Promise<Awaited<ReturnType<typeof fs.lstat>>> {
  return await readStats(fs.lstat, full, label);
};

/**
 * Reads directory entries.
 *
 * @param full - Absolute directory path.
 * @returns Directory entries.
 */
export const readdirPath = async function readdirPath(full: string): Promise<Dirent[]> {
  return await syscall(async () : Promise<Dirent[]> => await fs.readdir(full, { withFileTypes: true }), "access");
};

/**
 * Stats a path following symlinks.
 *
 * @param full - Absolute path.
 * @param label - Requested path for errors.
 * @returns Entry stats.
 */
export const statPath = async function statPath(full: string, label: string = full): Promise<Awaited<ReturnType<typeof fs.stat>>> {
  return await readStats(async (target: string) : Promise<Awaited<ReturnType<typeof fs.stat>>> => await fs.stat(target), full, label);
};

/**
 * Validates a caller path before resolution.
 *
 * @param target - Requested path.
 */
export const assertTarget = function assertTarget(target: string): void {
  if (typeof target !== "string" || target.length === ZERO) {
    throw new FsError("Target path is empty.", "empty");
  }
  if (target.includes("\0")) {
    throw new FsError("Target path contains a NUL byte.", "invalid");
  }
};

/**
 * Finds the deepest existing ancestor of an absolute path.
 *
 * @param absolutePath - Original absolute path.
 * @param node - Current ancestor.
 * @param tail - Missing components below the ancestor.
 * @returns Real ancestor path and missing tail components.
 */
export const deepestExistingAncestor = async function deepestExistingAncestor(
  absolutePath: string,
  node: string = absolutePath,
  tail: readonly string[] = [],
): Promise<{ real: string; tail: string[] }> {
  const root: string = path.parse(absolutePath).root;
  if (node !== root && typeof (await optionalLstat(node)) === "undefined") {
    return await deepestExistingAncestor(absolutePath, path.dirname(node), [path.basename(node), ...tail]);
  }
  const real: string = await syscall(async () : Promise<string> => await fs.realpath(node), "access");
  return { real, tail: [...tail] };
};
