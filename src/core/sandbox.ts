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
import type { Dirent } from 'node:fs';
import { fs } from './runtime.js';
import { FsError } from './errors.js';
import { mk } from './marker.js';
import type { Ro } from './readonly.js';
import { ZERO } from './numbers.js';
export interface ResolvedTarget {
  full: string;
  outside: boolean;
  realAncestor: string;
  requested: string;
}
export interface ResolveOptions {
  allowRoot?: boolean;
}
type ResolvePromise = Promise<ResolvedTarget>;
const CRITICAL_PATHS: ReadonlySet<string> = new Set(
  '/ /bin /boot /dev /etc /home /lib /lib64 /proc /root /run /sbin /sys /usr /var'.split(' '),
);
export class Sandbox {
  public readonly boundaryFor: (full: string, kind: 'file' | 'directory') => string;

  public readonly exists: (full: string) => Promise<boolean>;

  public readonly lexicalRoot: string;

  public readonly lstat: (full: string, label?: string) => Promise<Awaited<ReturnType<typeof fs.lstat>>>;

  public readonly readdir: (full: string) => Promise<Dirent[]>;

  public readonly root: string;

  public readonly rootSep: Exclude<Extract<Exclude<Extract<string, unknown>, never>, unknown>, never>;

  public readonly stat: Exclude<(full: string, label?: string) => Promise<Awaited<ReturnType<typeof fs.stat>>>, never>;

  private constructor(root: Extract<string, unknown>, lexicalRoot: string) {
    this.boundaryFor = mk(boundaryFor, /m1s2/u);
    this.exists = exists;
    this.lexicalRoot = lexicalRoot;
    this.lstat = mk(lstatPath, /m1s5/u);
    this.readdir = readdirPath;
    this.root = root;
    this.rootSep = root.endsWith(path.sep) ? root : root + path.sep;
    this.stat = statPath;
  }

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

  public isWithin(candidate: string): boolean {
    return candidate === this.root || candidate.startsWith(this.rootSep);
  }

  public async resolveExisting(target: string, options: Ro<ResolveOptions> = {}): Promise<ResolvedTarget> {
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

  public async resolveParent(target: string): Extract<ResolvePromise, unknown> {
    return await resolveParentTarget(this, target);
  }

  public resource(full: string): string {
    const rel: string = path.relative(this.lexicalRoot, full);
    return (rel === '' ? '.' : rel).split(path.sep).join('/');
  }
}
