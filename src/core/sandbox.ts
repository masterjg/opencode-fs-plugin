import type { Dirent } from "node:fs";
import { fs } from "./runtime.js";
import * as path from "node:path";
import { FsError, fromErrno, isMissing } from "./errors.js";
import { optionalLstat, syscall } from "./fsutil.js";

export interface ResolvedTarget {
  /** Absolute path to operate on. */
  full: string;
  /** True when the real location escapes the sandbox root. */
  outside: boolean;
  /** Path as requested by the caller, useful in error messages. */
  requested: string;
  /** Realpath of the deepest existing ancestor, or the target itself. */
  realAncestor: string;
}

export interface ResolveOptions {
  /** Allow the sandbox root itself as a target. */
  allowRoot?: boolean;
}

const CRITICAL_PATHS: ReadonlySet<string> = new Set(
  "/ /bin /boot /dev /etc /home /lib /lib64 /proc /root /run /sbin /sys /usr /var".split(" "),
);

/**
 * Runs one stats syscall and maps a missing target to a stable code.
 *
 * @param call - Stats call.
 * @param full - Canonical path.
 * @param label - Original requested path.
 * @returns Stats.
 */
async function readStats<T>(call: (target: string) => Promise<T>, full: string, label: string): Promise<T> {
  try {
    return await call(full);
  } catch (error: unknown) {
    if (isMissing(error)) throw new FsError(`Not found: "${label}"`, "not-found");
    throw fromErrno(error, "access");
  }
}

/**
 * An asynchronous, symlink-aware filesystem sandbox.
 *
 * The root is canonicalized once. Every public resolver follows symlinks for
 * *traversed* components and reports whether the real target escapes the root.
 * Outside targets are not rejected here; callers gate them with the
 * external_directory permission, exactly like OpenCode's built-ins.
 */
export class Sandbox {
  readonly root: string;
  readonly lexicalRoot: string;
  private readonly rootSep: string;

  /**
   *
   * @param root -
   * @param lexicalRoot -
   */
  private constructor(root: string, lexicalRoot: string) {
    this.root = root;
    this.lexicalRoot = lexicalRoot;
    this.rootSep = root.endsWith(path.sep) ? root : root + path.sep;
  }

  /**
   *
   * @param rawRoot -
   * @returns
   */
  static async create(rawRoot: string): Promise<Sandbox> {
    if (typeof rawRoot !== "string" || rawRoot.length === 0) {
      throw new FsError("Sandbox root is empty.", "empty");
    }
    const lexicalRoot: string = path.resolve(rawRoot);
    let root: string;
    try {
      root = await fs.realpath(lexicalRoot);
    } catch {
      root = lexicalRoot;
    }
    return new Sandbox(root, lexicalRoot);
  }

  /**
   *
   * @param candidate -
   * @returns
   */
  isWithin(candidate: string): boolean {
    return candidate === this.root || candidate.startsWith(this.rootSep);
  }

  /** Convert an absolute path to the permission resource form.
   *
   * @param full -
   * @returns
   */
  resource(full: string): string {
    const rel: string = path.relative(this.lexicalRoot, full);
    return (rel === "" ? "." : rel).split(path.sep).join("/");
  }

  /**
   * Resolve a path that is about to be created. Only the parent chain is
   * followed; an existing final symlink is left as the link itself so callers
   * can replace it (for example `ln -f`) instead of silently touching its
   * target.
   *
   * @param target -
   * @returns
   */
  resolveForCreate(target: string): Promise<ResolvedTarget> {
    return this.createTarget(target, this.root, true);
  }

  /**
   * Builds the target for a path that may be created.
   *
   * @param target - Requested path.
   * @param base - Directory the path resolves under.
   * @param allowRoot - Keep the base itself as a valid target.
   * @returns Resolved target.
   */
  private async createTarget(target: string, base: string, allowRoot: boolean): Promise<ResolvedTarget> {
    this.assertTarget(target);
    const abs: string = path.resolve(base, target);
    if (allowRoot && abs === base) return this.resolved(base, target, base, false);
    const { real, tail }: { real: string; tail: string[]; } = await this.deepestExistingAncestor(path.dirname(abs));
    const full: string = path.join(
      real,
      ...tail,
      path.basename(abs),
    );
    return this.resolved(full, target, real);
  }

  /**
   * Resolve an existing target without following its final component. Used by
   * deletion, rename, lstat-style metadata, and symlink operations.
   *
   * @param target -
   * @param options -
   * @returns
   */
  async resolveExisting(target: string, options: ResolveOptions = {}): Promise<ResolvedTarget> {
    const abs: string = this.absolute(target);
    if (!options.allowRoot && abs === this.root) {
      throw new FsError(`Blocked: the sandbox root itself (${this.root}) is a hard stop.`, "outside");
    }
    await this.lstat(abs, target);
    const { real: parentReal, tail }: { real: string; tail: string[]; } = await this.deepestExistingAncestor(path.dirname(abs));
    return this.resolved(abs, target, parentReal, tail.length > 0 || !this.isWithin(parentReal));
  }

  /** Resolve an existing target, following a final symlink.
   *
   * @param target -
   * @returns
   */
  async resolveFollow(target: string): Promise<ResolvedTarget> {
    const real: string = await readStats<string>(fs.realpath, this.absolute(target), target);
    return this.resolved(real, target, real);
  }

  /**
   * Resolve the real path a following syscall will mutate. Existing final
   * symlinks and chains are followed; a dangling link resolves to the path its
   * target would create, so callers can gate that location before writing.
   *
   * @param target -
   * @returns
   */
  async resolveForWrite(target: string): Promise<ResolvedTarget> {
    let node: string = this.absolute(target);
    for (let hops: number = 0; ; hops++) {
      const stats: Awaited<ReturnType<typeof fs.lstat>> | undefined = await optionalLstat(node);
      if (stats === undefined) {
        const created: ResolvedTarget = await this.resolveForCreate(node);
        return { ...created, requested: target };
      }
      if (!stats.isSymbolicLink()) return this.canonicalTarget(node, target);
      if (hops >= 40) throw new FsError(`Too many symbolic links: "${target}".`, "io");
      node = path.resolve(path.dirname(node), await syscall(() : Promise<string> => fs.readlink(node), "access"));
    }
  }

  /**
   * Report the canonical location of an existing path.
   *
   * @param node -
   * @param target -
   * @returns
   */
  private async canonicalTarget(node: string, target: string): Promise<ResolvedTarget> {
    const real: string = await syscall(() : Promise<string> => fs.realpath(node), "access");
    const resolved: ResolvedTarget = this.resolved(real, target, real);
    return resolved;
  }

  /** Resolve the parent of a target that may be created or replaced.
   *
   * @param target -
   * @returns
   */
  async resolveParent(target: string): Promise<ResolvedTarget> {
    const { real, tail }: { real: string; tail: string[]; } = await this.deepestExistingAncestor(path.dirname(this.absolute(target)));
    const parent: string = tail.length > 0 ? path.join(real, ...tail) : real;
    return this.resolved(parent, target, real);
  }

  /**
   *
   * @param full -
   * @param label -
   * @returns
   */
  lstat(full: string, label: string = full): Promise<Awaited<ReturnType<typeof fs.lstat>>> {
    return readStats(fs.lstat, full, label);
  }

  /**
   *
   * @param full -
   * @returns
   */
  async readdir(full: string): Promise<Dirent[]> {
    return syscall(() : Promise<Dirent[]> => fs.readdir(full, { withFileTypes: true }), "access");
  }

  /**
   *
   * @param full -
   * @param label -
   * @returns
   */
  async stat(full: string, label: string = full): Promise<Awaited<ReturnType<typeof fs.stat>>> {
    return readStats((target: string) : Promise<Awaited<ReturnType<typeof fs.stat>>> => fs.stat(target), full, label);
  }

  /**
   *
   * @param full -
   * @returns
   */
  async exists(full: string): Promise<boolean> {
    return (await optionalLstat(full)) !== undefined;
  }

  /** Refuse destructive operations on the root, its ancestors, and core paths.
   *
   * @param full -
   */
  assertSafeToDelete(full: string): void {
    const resolved: string = path.resolve(full);
    if (resolved === this.root) {
      throw new FsError(`Blocked: the sandbox root itself (${this.root}) cannot be removed.`, "outside");
    }
    if (this.root.startsWith(resolved + path.sep) || resolved === path.parse(resolved).root) {
      throw new FsError(`Blocked: "${resolved}" is an ancestor of the sandbox root.`, "outside");
    }
    if (CRITICAL_PATHS.has(resolved)) {
      throw new FsError(`Blocked: refusing a destructive operation on "${resolved}".`, "outside");
    }
  }

  /** Boundary directory used for the external_directory permission.
   *
   * @param full -
   * @param kind -
   * @returns
   */
  boundaryFor(full: string, kind: "file" | "directory"): string {
    return kind === "directory" ? full : path.dirname(full);
  }

  /**
   * Builds a resolved target, deriving containment when it is not supplied.
   *
   * @param full - Canonical path.
   * @param target - Path as requested.
   * @param realAncestor - Real path of the deepest existing ancestor.
   * @param outside - Explicit escape flag.
   * @returns Resolved target.
   */
  private resolved(full: string, target: string, realAncestor: string, outside: boolean = !this.isWithin(realAncestor)): ResolvedTarget {
    return {
      full,
      outside,
      requested: target,
      realAncestor,
    };
  }

  /**
   * Validates a target and returns its absolute sandbox path.
   *
   * @param target - Requested path.
   * @returns Absolute path.
   */
  private absolute(target: string): string {
    this.assertTarget(target);
    return path.resolve(this.root, target);
  }

  /**
   *
   * @param target -
   */
  private assertTarget(target: string): void {
    if (typeof target !== "string" || target.length === 0) {
      throw new FsError("Target path is empty.", "empty");
    }
    if (target.includes("\0")) {
      throw new FsError("Target path contains a NUL byte.", "invalid");
    }
  }

  /**
   *
   * @param abs -
   * @returns
   */
  private async deepestExistingAncestor(abs: string): Promise<{ real: string; tail: string[] }> {
    let node: string = abs;
    const root: string = path.parse(node).root;
    const tail: string[] = [];
    while (node !== root) {
      if (await optionalLstat(node) !== undefined) break;
      tail.unshift(path.basename(node));
      node = path.dirname(node);
    }
    const real: string = await syscall(() : Promise<string> => fs.realpath(node), "access");
    return { real, tail };
  }
}
