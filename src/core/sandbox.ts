import type { Dirent } from "node:fs";
import { fs } from "./runtime.js";
import * as path from "node:path";
import { FsError, fromErrno, isMissing } from "./errors.js";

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

const CRITICAL_PATHS: Set<string> = new Set<string>([
  "/",
  "/bin",
  "/boot",
  "/dev",
  "/etc",
  "/home",
  "/lib",
  "/lib64",
  "/proc",
  "/root",
  "/run",
  "/sbin",
  "/sys",
  "/usr",
  "/var",
]);

/**
 * lstat that reports a missing path as `undefined`.
 *
 * @param node -
 * @returns
 */
async function lstatOptional(node: string): Promise<Awaited<ReturnType<typeof fs.lstat>> | undefined> {
  try {
    return await fs.lstat(node);
  } catch (error: unknown) {
    if (!isMissing(error)) throw fromErrno(error, "access");
    return undefined;
  }
}

/**
 * Reads a symbolic link target, mapping an OS failure to a stable code.
 *
 * @param node -
 * @returns
 */
async function readLink(node: string): Promise<string> {
  try {
    return await fs.readlink(node);
  } catch (error: unknown) {
    throw fromErrno(error, "access");
  }
}

/**
 * Canonicalizes a path, mapping an OS failure to a stable code.
 *
 * @param node -
 * @returns
 */
async function realpath(node: string): Promise<string> {
  try {
    return await fs.realpath(node);
  } catch (error: unknown) {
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
 *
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
  async resolveForCreate(target: string): Promise<ResolvedTarget> {
    this.assertTarget(target);
    const abs: string = path.resolve(this.root, target);
    if (abs === this.root) {
      return {
        full: this.root,
        outside: false,
        requested: target,
        realAncestor: this.root,
      };
    }
    const parentAbs: string = path.dirname(abs);
    const { real, tail }: { real: string; tail: string[]; } = await this.deepestExistingAncestor(parentAbs);
    const full: string = path.join(
      real,
      ...tail,
      path.basename(abs),
    );
    return {
      full,
      outside: !this.isWithin(real),
      requested: target,
      realAncestor: real,
    };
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
    this.assertTarget(target);
    const abs: string = path.resolve(this.root, target);
    if (!options.allowRoot && abs === this.root) {
      throw new FsError(`Blocked: the sandbox root itself (${this.root}) is a hard stop.`, "outside");
    }
    await this.lstat(abs, target);
    const parentAbs: string = path.dirname(abs);
    const { real: parentReal, tail }: { real: string; tail: string[]; } = await this.deepestExistingAncestor(parentAbs);
    return {
      full: abs,
      outside: tail.length > 0 || !this.isWithin(parentReal),
      requested: target,
      realAncestor: parentReal,
    };
  }

  /** Resolve an existing target, following a final symlink.
   *
   * @param target -
   * @returns
   */
  async resolveFollow(target: string): Promise<ResolvedTarget> {
    this.assertTarget(target);
    const abs: string = path.resolve(this.root, target);
    let real: string;
    try {
      real = await fs.realpath(abs);
    } catch (error: unknown) {
      if (isMissing(error)) throw new FsError(`Not found: "${target}"`, "not-found");
      throw fromErrno(error, "access");
    }
    return {
      full: real,
      outside: !this.isWithin(real),
      requested: target,
      realAncestor: real,
    };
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
    this.assertTarget(target);
    let node: string = path.resolve(this.root, target);
    for (let hops: number = 0; ; hops++) {
      const stats: Awaited<ReturnType<typeof fs.lstat>> | undefined = await lstatOptional(node);
      if (stats === undefined) {
        const created: ResolvedTarget = await this.resolveForCreate(node);
        return { ...created, requested: target };
      }
      if (!stats.isSymbolicLink()) return this.canonicalTarget(node, target);
      if (hops >= 40) throw new FsError(`Too many symbolic links: "${target}".`, "io");
      node = path.resolve(path.dirname(node), await readLink(node));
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
    const real: string = await realpath(node);
    return {
      full: real,
      outside: !this.isWithin(real),
      requested: target,
      realAncestor: real,
    };
  }

  /** Resolve the parent of a target that may be created or replaced.
   *
   * @param target -
   * @returns
   */
  async resolveParent(target: string): Promise<ResolvedTarget> {
    this.assertTarget(target);
    const abs: string = path.resolve(this.root, target);
    const parentAbs: string = path.dirname(abs);
    const { real, tail }: { real: string; tail: string[]; } = await this.deepestExistingAncestor(parentAbs);
    const parent: string = tail.length > 0 ? path.join(real, ...tail) : real;
    return {
      full: parent,
      outside: !this.isWithin(real),
      requested: target,
      realAncestor: real,
    };
  }

  /**
   *
   * @param full -
   * @param label -
   * @returns
   */
  async lstat(full: string, label: string = full): Promise<Awaited<ReturnType<typeof fs.lstat>>> {
    return readStats(fs.lstat, full, label);
  }

  /**
   *
   * @param full -
   * @param label -
   * @returns
   */
  async stat(full: string, label: string = full): Promise<Awaited<ReturnType<typeof fs.stat>>> {
    return readStats(fs.stat, full, label);
  }

  /**
   *
   * @param full -
   * @returns
   */
  async readdir(full: string): Promise<Dirent[]> {
    try {
      return await fs.readdir(full, { withFileTypes: true });
    } catch (error: unknown) {
      throw fromErrno(error, "access");
    }
  }

  /**
   *
   * @param full -
   * @returns
   */
  async exists(full: string): Promise<boolean> {
    try {
      await fs.lstat(full);
      return true;
    } catch (error: unknown) {
      if (isMissing(error)) return false;
      throw fromErrno(error, "access");
    }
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
      try {
        await fs.lstat(node);
        break;
      } catch (error: unknown) {
        if (!isMissing(error)) throw fromErrno(error, "access");
      }
      tail.unshift(path.basename(node));
      node = path.dirname(node);
    }
    let real: string;
    try {
      real = await fs.realpath(node);
    } catch (error: unknown) {
      throw fromErrno(error, "access");
    }
    return { real, tail };
  }
}
