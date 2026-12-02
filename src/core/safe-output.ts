import * as fs from "node:fs/promises";
import * as path from "node:path";
import { constants } from "node:fs";
import type { Stats } from "node:fs";
import { FsError, errnoCode, fromErrno, isMissing } from "./errors.js";
import type { PermissionGate } from "./permissions.js";
import type { ResolvedTarget, Sandbox } from "./sandbox.js";

/**
 * Captures the process umask once at startup. Node has no non-deprecated
 * getter; only the setter overload reports the previous mask, so set a
 * placeholder and restore it in the same synchronous turn.
 *
 * @returns {number}
 */
function captureUmask(): number {
  const current: number = process.umask(0o022);
  process.umask(current);
  return current;
}

const PROCESS_UMASK: number = captureUmask();

/**
 * Resolve the path a following write actually reaches. Existing final
 * symlinks (including a dangling link's would-be target) are followed so the
 * permission gate sees the real destination, not only the link path.
 *
 * @param {Sandbox} sandbox
 * @param {string} target
 * @returns {Promise<ResolvedTarget>}
 */
export async function resolveOutputTarget(sandbox: Sandbox, target: string): Promise<ResolvedTarget> {
  return sandbox.resolveForWrite(target);
}

/** Permission boundary for a file output is its containing directory.
 *
 * @param {string} full
 * @returns {string}
 */
export function outputBoundary(full: string): string {
  return path.dirname(full);
}

/**
 * Open a file for a direct write without following a final symlink. The caller
 * resolves and gates the canonical target first; `O_NOFOLLOW` closes the gap
 * where the final component is swapped for a link after that check.
 *
 * @param {string} full
 * @param {boolean} [append]
 * @param {number} [mode]
 * @returns {Promise<fs.FileHandle>}
 */
export async function openOutput(
  full: string,
  append?: boolean,
  mode?: number,
): Promise<fs.FileHandle> {
  const flags: number = append
    ? constants.O_WRONLY | constants.O_APPEND | constants.O_CREAT | constants.O_NOFOLLOW
    : constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC | constants.O_NOFOLLOW;
  try {
    return await fs.open(
      full,
      flags,
      mode,
    );
  } catch (error: unknown) {
    throw fromErrno(error);
  }
}

/**
 * Throws an interrupted FsError when the signal aborted.
 *
 * @param {AbortSignal} [signal]
 */
export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted === true) throw new FsError("Operation interrupted.", "interrupted");
}

/**
 * Write every byte of a buffer, retrying partial writes. A zero-progress write
 * is a hard I/O error, never a silent truncation.
 *
 * @param {fs.FileHandle} handle
 * @param {Buffer} data
 * @param {number} [position]
 * @param {AbortSignal} [signal]
 * @returns {Promise<void>}
 */
export async function writeFully(
  handle: fs.FileHandle,
  data: Buffer,
  position?: number,
  signal?: AbortSignal,
): Promise<void> {
  let offset: number = 0;
  while (offset < data.length) {
    throwIfAborted(signal);
    let bytesWritten: number;
    try {
      ({ bytesWritten } = await handle.write(
        data,
        offset,
        data.length - offset,
        position === undefined ? undefined : position + offset,
      ));
    } catch (error: unknown) {
      throw fromErrno(error);
    }
    if (bytesWritten <= 0) throw new FsError("Short write: no bytes written.", "io");
    offset += bytesWritten;
  }
}

/**
 * Writes a buffer or a stream of buffers to an open handle.
 *
 * @param {fs.FileHandle} handle
 * @param {Buffer | AsyncIterable<Buffer>} data
 * @param {AbortSignal} [signal]
 * @returns {Promise<void>}
 */
async function writeData(
  handle: fs.FileHandle,
  data: Buffer | AsyncIterable<Buffer>,
  signal?: AbortSignal,
): Promise<void> {
  if (Buffer.isBuffer(data)) {
    await writeFully(
      handle,
      data,
      undefined,
      signal,
    );
    return;
  }
  for await (const chunk of data) {
    await writeFully(
      handle,
      chunk,
      undefined,
      signal,
    );
  }
}

/** Write a buffer or stream to an already-resolved output path.
 * @primary
 *
 * @param {string} full
 * @param {Buffer | AsyncIterable<Buffer>} data
 * @param {boolean} [append]
 * @param {number} [mode]
 * @param {AbortSignal} [signal]
 * @param {number} [finalMode]
 * @returns {Promise<void>}
 */
export async function writeOutput(
  full: string,
  data: Buffer | AsyncIterable<Buffer>,
  append?: boolean,
  mode?: number,
  signal?: AbortSignal,
  finalMode?: number,
): Promise<void> {
  throwIfAborted(signal);
  let handle: fs.FileHandle | undefined;
  try {
    handle = await openOutput(
      full,
      append,
      mode,
    );
    await writeData(
      handle,
      data,
      signal,
    );
    if (finalMode !== undefined) await handle.chmod(finalMode);
  } catch (error: unknown) {
    if (error instanceof FsError) throw error;
    throw fromErrno(error);
  } finally {
    await handle?.close();
  }
}

/**
 * Change a directory mode through an O_DIRECTORY|O_NOFOLLOW handle. An
 * unreadable directory (EACCES on O_RDONLY) falls back to path chmod only
 * after lstat confirms a real, non-symlink directory. That narrow fallback
 * retains the final-component swap race; ordinary readable directories stay
 * on the handle path.
 *
 * @param {string} full
 * @param {number} mode
 * @returns {Promise<void>}
 */
export async function chmodDirectoryNoFollow(full: string, mode: number): Promise<void> {
  let handle: fs.FileHandle | undefined;
  try {
    handle = await fs.open(
      full,
      constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW,
    );
    await handle.chmod(mode);
    return;
  } catch (error: unknown) {
    if (errnoCode(error) !== "EACCES") throw fromErrno(error);
    try {
      const stats: Stats = await fs.lstat(full);
      if (!stats.isDirectory()) {
        throw new FsError(`Blocked directory mode: "${full}" is not a directory.`, "archive");
      }
      await fs.chmod(full, mode);
    } catch (fallbackError: unknown) {
      if (fallbackError instanceof FsError) throw fallbackError;
      throw fromErrno(fallbackError);
    }
  } finally {
    await handle?.close();
  }
}

export type ArchiveEntryKind = "file" | "directory" | "symlink";

/** File bits safe to apply: strip suid/sgid/sticky, then respect umask.
 *
 * @param {number} mode
 * @param {number} [umask]
 * @returns {number}
 */
export function safeMode(mode: number, umask: number = PROCESS_UMASK): number {
  return (mode & 0o777) & ~umask;
}

/** Directory bits: strip suid/sgid, preserve sticky, then respect umask.
 *
 * @param {number} mode
 * @param {number} [umask]
 * @returns {number}
 */
export function safeDirectoryMode(mode: number, umask: number = PROCESS_UMASK): number {
  return (mode & 0o1000) | ((mode & 0o777) & ~umask);
}

/**
 * lstat that reports a missing path as `undefined`.
 *
 * @param {string} full
 * @returns {Promise<Awaited<ReturnType<typeof fs.lstat>> | undefined>}
 */
async function lstatIfPresent(full: string): Promise<Awaited<ReturnType<typeof fs.lstat>> | undefined> {
  try {
    return await fs.lstat(full);
  } catch (error: unknown) {
    if (!isMissing(error)) throw fromErrno(error, "access");
    return undefined;
  }
}

/**
 * Rejects an archive target that already exists as a link, or any existing
 * target for a link member.
 *
 * @param {string} destination
 * @param {ArchiveEntryKind} kind
 * @param {Awaited<ReturnType<typeof fs.lstat>> | undefined} stats
 */
function assertArchiveTargetKind(
  destination: string,
  kind: ArchiveEntryKind,
  stats: Awaited<ReturnType<typeof fs.lstat>> | undefined,
): void {
  if (stats === undefined) return;
  if (stats.isSymbolicLink()) {
    throw new FsError(`Blocked archive path: "${destination}" is a symbolic link.`, "archive");
  }
  if (kind === "symlink") {
    throw new FsError(`Blocked archive path: "${destination}" already exists.`, "archive");
  }
}

/**
 * Resolve an archive extraction destination in its canonical parent, refusing
 * an existing final symlink. A target that leaves the sandbox is allowed only
 * through the later bulk `external_directory` gate; one that stays inside the
 * sandbox but escapes the extraction root is refused here.
 *
 * @param {Sandbox} sandbox
 * @param {string} root
 * @param {string} destination
 * @param {ArchiveEntryKind} kind
 * @returns {Promise<ResolvedTarget>}
 */
export async function resolveArchiveTarget(
  sandbox: Sandbox,
  root: string,
  destination: string,
  kind: ArchiveEntryKind,
): Promise<ResolvedTarget> {
  const target: ResolvedTarget = await sandbox.resolveForCreate(destination);
  assertArchiveTargetKind(
    destination,
    kind,
    await lstatIfPresent(target.full),
  );
  if (!isWithinRoot(root, target.full) && !target.outside) {
    throw new FsError(`Blocked archive path: "${destination}" escapes the extraction root.`, "archive");
  }
  return target;
}

export interface ArchivePlan {
  readonly target: ResolvedTarget;
  readonly kind: ArchiveEntryKind;
}

/** Assert one bulk permission request for all planned extraction targets.
 *
 * @param {PermissionGate} gate
 * @param {readonly ArchivePlan[]} plans
 * @param {{ target: ResolvedTarget; boundary: string }} root
 * @returns {Promise<void>}
 */
export async function assertArchivePlan(
  gate: PermissionGate,
  plans: readonly ArchivePlan[],
  root: { target: ResolvedTarget; boundary: string },
): Promise<void> {
  const entries: { target: ResolvedTarget; boundary: string; }[] = plans.map(({ target, kind }: ArchivePlan) : { target: ResolvedTarget; boundary: string; } => ({
    target,
    boundary: kind === "directory" ? target.full : outputBoundary(target.full),
  }));
  entries.push(root);
  await gate.assert(entries);
}

/**
 * Directory plans to apply modes for: canonical target deduplicated with the
 * last archive entry winning, deepest path first.
 *
 * @param {readonly T[]} plans
 * @returns {T[]}
 */
export function finalDirectoryPlans<T extends { target: ResolvedTarget; kind: ArchiveEntryKind }>(
  plans: readonly T[],
): T[] {
  const last: Map<string, T> = new Map<string, T>();
  for (const plan of plans) {
    if (plan.kind === "directory") last.set(plan.target.full, plan);
  }
  return [...last.values()].sort(
    (a: T, b: T) : number => b.target.full.split(path.sep).length - a.target.full.split(path.sep).length,
  );
}

/**
 * Collects the canonical targets of every symlink member.
 *
 * @param {readonly ArchivePlan[]} plans
 * @returns {Set<string>}
 */
function symlinkTargets(plans: readonly ArchivePlan[]): Set<string> {
  return new Set(
    plans.filter((plan: ArchivePlan) : boolean => plan.kind === "symlink").map((plan: ArchivePlan) : string => plan.target.full),
  );
}

/**
 * Rejects one member that collides with, or lives beneath, a link member.
 *
 * @param {ArchivePlan} plan
 * @param {ReadonlySet<string>} links
 * @param {Set<string>} seenLinks
 */
function assertSymlinkMember(
  plan: ArchivePlan,
  links: ReadonlySet<string>,
  seenLinks: Set<string>,
): void {
  const full: string = plan.target.full;
  if (links.has(full)) {
    if (plan.kind !== "symlink" || seenLinks.has(full)) {
      throw new FsError(`Blocked archive path: "${full}" collides with a symlink member.`, "archive");
    }
    seenLinks.add(full);
  }
  for (let parent: string = path.dirname(full); parent !== path.dirname(parent); parent = path.dirname(parent)) {
    if (links.has(parent)) {
      throw new FsError(`Blocked archive path: "${full}" is beneath a symlink member.`, "archive");
    }
  }
}

/**
 * Reject members that collide with, or live beneath, an archive-created
 * symlink. Such descendants would otherwise be written through the newly
 * created link during extraction.
 *
 * @param {readonly ArchivePlan[]} plans
 */
export function assertArchiveSymlinkPlan(plans: readonly ArchivePlan[]): void {
  const links: Set<string> = symlinkTargets(plans);
  if (links.size === 0) return;
  const seenLinks: Set<string> = new Set<string>();
  for (const plan of plans) {
    assertSymlinkMember(
      plan,
      links,
      seenLinks,
    );
  }
}

/**
 * Safe member name for archive creation. Relative sources keep their safe
 * relative layout; absolute sources are named relative to the base first, then
 * the project root; unsafe or external sources fall back to the basename.
 *
 * @param {string} requested
 * @param {string} full
 * @param {string} base
 * @param {string} root
 * @returns {string}
 */
export function archiveSourceName(requested: string, full: string, base: string, root: string): string {
  if (!path.isAbsolute(requested)) {
    const normalized: string = path.normalize(requested);
    if (!path.isAbsolute(normalized) && !normalized.split(path.sep).includes("..")) {
      return normalized;
    }
  } else {
    const fromBase: string | undefined = relativeMember(base, full);
    if (fromBase !== undefined) return fromBase;
    const fromRoot: string | undefined = relativeMember(root, full);
    if (fromRoot !== undefined) return fromRoot;
  }
  return path.basename(full);
}

/**
 * @param {string} parent
 * @param {string} child
 * @returns {string | undefined}
 */
function relativeMember(parent: string, child: string): string | undefined {
  if (!isWithinRoot(parent, child)) return undefined;
  const relative: string = path.relative(parent, child);
  return relative === "" ? undefined : relative;
}

/** Reject archived symlink targets that are absolute, empty, or traversing.
 *
 * @param {string} linkname
 */
export function assertSafeLinkTarget(linkname: string): void {
  if (linkname.length === 0 || linkname.includes("\0")) {
    throw new FsError(`Blocked symlink target: ${JSON.stringify(linkname)}`, "archive");
  }
  if (path.isAbsolute(linkname) || linkname.split("/").includes("..")) {
    throw new FsError(`Blocked symlink target: ${linkname}`, "archive");
  }
}

/**
 * Reports whether a path is inside a root.
 *
 * @param {string} root
 * @param {string} target
 * @returns {boolean}
 */
function isWithinRoot(root: string, target: string): boolean {
  const rel: string = path.relative(root, target);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}
