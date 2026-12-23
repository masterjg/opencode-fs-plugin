import * as path from 'node:path';
import {
  boundaryFor,
  exists,
  lstatPath,
  readdirPath,
  statPath,
} from './sandbox-helpers.js';
import {
  resolveExistingTarget,
  resolveFollowTarget,
  resolveForCreateTarget,
  resolveForWriteTarget,
  resolveParentTarget,
} from './sandbox-ops.js';
import type { DeepReadonly } from './readonly.js';
import type { Dirent } from 'node:fs';
import { fs } from './runtime.js';
import { FsError } from './errors.js';
import { ZERO } from './numbers.js';

export interface ResolvedTarget {

  /** Absolute path to operate on. */
  full: string;

  /** True when the real location escapes the sandbox root. */
  outside: boolean;

  /** Realpath of the deepest existing ancestor, or the target itself. */
  realAncestor: string;

  /** Path as requested by the caller, useful in error messages. */
  requested: string;
}

export interface ResolveOptions {

  /** Allow the sandbox root itself as a target. */
  allowRoot?: boolean;
}
type ResolvePromise = Promise<ResolvedTarget>;

const CRITICAL_PATHS: ReadonlySet<string> = new Set(
  '/ /bin /boot /dev /etc /home /lib /lib64 /proc /root /run /sbin /sys /usr /var'.split(' '),
);

/** Asynchronous, symlink-aware filesystem sandbox rooted at a canonical path. */
export class Sandbox {
  public readonly boundaryFor: (full: string, kind: 'file' | 'directory') => string;

  public readonly exists: (full: string) => Promise<boolean>;

  public readonly lexicalRoot: string;

  public readonly lstat: (full: string, label?: string) => Promise<Awaited<ReturnType<typeof fs.lstat>>>;

  public readonly readdir: (full: string) => Promise<Dirent[]>;

  public readonly root: string;

  public readonly rootSep: string;

  public readonly stat: (full: string, label?: string) => Promise<Awaited<ReturnType<typeof fs.stat>>>;

  /**
   * Create a sandbox from resolved root paths.
   * @param root - Canonical root path.
   * @param lexicalRoot - Lexical root path.
   */
  private constructor(root: string, lexicalRoot: string) {
    this.boundaryFor = boundaryFor;
    this.exists = exists;
    this.lexicalRoot = lexicalRoot;
    this.lstat = lstatPath;
    this.readdir = readdirPath;
    this.root = root;
    this.rootSep = root.endsWith(path.sep) ? root : root + path.sep;
    this.stat = statPath;
  }

  /** Creates a sandbox rooted at a raw path. @param rawRoot - Raw root path. @returns The sandbox. */
  public static async create(rawRoot: string): Promise<Sandbox> {
    if (typeof rawRoot !== 'string' || rawRoot.length === ZERO) {
      throw new FsError('Sandbox root is empty.', 'empty');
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

  /** Refuses destructive operations on the root, its ancestors, and core paths. @param full - Absolute target path. */
  public assertSafeToDelete(full: string): void {
    const resolved: string = path.resolve(full);
    if (resolved === this.root) {
      throw new FsError(`Blocked: the sandbox root itself (${this.root}) cannot be removed.`, 'outside');
    }
    if (this.root.startsWith(resolved + path.sep) || resolved === path.parse(resolved).root) {
      throw new FsError(`Blocked: "${resolved}" is an ancestor of the sandbox root.`, 'outside');
    }
    if (CRITICAL_PATHS.has(resolved)) {
      throw new FsError(`Blocked: refusing a destructive operation on "${resolved}".`, 'outside');
    }
  }

  /**
   * Reports whether a path stays within the sandbox root.
   * @param candidate - Candidate path.
   * @returns True when within the root.
   */
  public isWithin(candidate: string): boolean {
    return candidate === this.root || candidate.startsWith(this.rootSep);
  }

  /** Resolve sandbox targets for existing, follow, create, write, and parent lookups. */
  public async resolveExisting(target: string, options: DeepReadonly<ResolveOptions> = {}): Promise<ResolvedTarget> {
    return await resolveExistingTarget(
      this,
      target,
      options,
    );
  }

  public async resolveFollow(target: string): ResolvePromise {
    const resolved: ResolvedTarget = await resolveFollowTarget(this, target);
    return resolved;
  }

  public async resolveForCreate(target: string): ResolvePromise {
    return await resolveForCreateTarget(this, target);
  }

  public async resolveForWrite(target: string): Promise<ResolvedTarget> {
    const resolver = resolveForWriteTarget;
    return await resolver(this, target);
  }

  public async resolveParent(target: string): ResolvePromise {
    return await resolveParentTarget(this, target);
  }

  /**
   * Convert an absolute path to the permission resource form.
   * @param full - Absolute path.
   * @returns Permission resource.
   */
  public resource(full: string): string {
    const rel: string = path.relative(this.lexicalRoot, full);
    return (rel === '' ? '.' : rel).split(path.sep).join('/');
  }
}
