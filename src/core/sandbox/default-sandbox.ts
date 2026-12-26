import * as path from 'node:path';
import type { Dirent, Stats } from 'node:fs';
import { boundaryFor } from './boundary-for.js';
import type { ErrorNormalizer } from '../support/errors/error-normalizer.js';
import { FsError } from '../support/errors/fs-error.js';
import { isWithinRoot } from './is-within-root.js';
import { readStats } from './read-stats.js';
import type { ResolvedTarget } from './resolved-target.js';
import { resolveExistingTarget } from './resolve-existing-target.js';
import { resolveFollowTarget } from './resolve-follow-target.js';
import { resolveForCreateTarget } from './resolve-for-create-target.js';
import { resolveForWriteTarget } from './resolve-for-write-target.js';
import type { ResolveOptions } from './resolve-options.js';
import { resolveParentTarget } from './resolve-parent-target.js';
import type { Ro } from '../support/readonly/ro.js';
import type { Runtime } from '../runtime/runtime.js';
import type { Sandbox } from './sandbox.js';
import type { SandboxContext } from './sandbox-context.js';

const CRITICAL_PATHS: ReadonlySet<string> = new Set(
  '/ /bin /boot /dev /etc /home /lib /lib64 /proc /root /run /sbin /sys /usr /var'.split(' '),
);

/** Default symlink-aware sandbox enforcing lexical and realpath containment. */
export class DefaultSandbox implements Sandbox {
  public readonly lexicalRoot: string;

  public readonly root: string;

  public readonly rootSep: string;

  private readonly boundaryResolver = boundaryFor;

  private readonly context: Ro<SandboxContext>;

  public constructor(
    runtime: Ro<Runtime>,
    errors: ErrorNormalizer,
    root: string,
    lexicalRoot: string,
  ) {
    this.lexicalRoot = lexicalRoot;
    this.root = root;
    this.rootSep = root.endsWith(path.sep) ? root : root + path.sep;
    this.context = {
      errors,
      lexicalRoot,
      root,
      rootSep: this.rootSep,
      runtime,
    };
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

  public boundaryFor(full: string, kind: 'file' | 'directory'): string {
    return this.boundaryResolver(full, kind);
  }

  public async exists(full: string): Promise<boolean> {
    try {
      await this.context.runtime.fs.lstat(full);
      return true;
    } catch (error: unknown) {
      if (this.context.errors.isMissing(error)) {
        return false;
      }
      throw this.context.errors.from(error, 'access');
    }
  }

  public isWithin(candidate: string): boolean {
    return isWithinRoot(this, candidate);
  }

  public async lstat(full: string, label?: string): Promise<Stats> {
    return await this.readPath(
      async (target: string): Promise<Stats> => await this.context.runtime.fs.lstat(target),
      full,
      label,
    );
  }

  public async readdir(full: string): Promise<Dirent[]> {
    try {
      return await this.context.runtime.fs.readdir(full, { withFileTypes: true });
    } catch (error: unknown) {
      throw this.context.errors.from(error, 'access');
    }
  }

  public async resolveExisting(target: string, options: Ro<ResolveOptions> = {}): Promise<ResolvedTarget> {
    return await resolveExistingTarget(
      this.context,
      target,
      options,
    );
  }

  public async resolveFollow(target: string): Promise<ResolvedTarget> {
    return await resolveFollowTarget(this.context, target);
  }

  public async resolveForCreate(target: string): Promise<ResolvedTarget> {
    return await resolveForCreateTarget(this.context, target);
  }

  public async resolveForWrite(target: string): Promise<ResolvedTarget> {
    return await resolveForWriteTarget(this.context, target);
  }

  public async resolveParent(target: string): Promise<ResolvedTarget> {
    return await resolveParentTarget(this.context, target);
  }

  public resource(full: string): string {
    const rel: string = path.relative(this.lexicalRoot, full);
    return (rel === '' ? '.' : rel).split(path.sep).join('/');
  }

  public async stat(full: string, label?: string): Promise<Stats> {
    return await this.readPath(
      async (target: string): Promise<Stats> => await this.context.runtime.fs.stat(target),
      full,
      label,
    );
  }

  private async readPath<T>(
    call: (target: string) => Promise<T>,
    full: string,
    label?: string,
  ): Promise<T> {
    const shown: string = typeof label === 'undefined' ? full : label;
    return await readStats(
      this.context.errors,
      call,
      full,
      shown,
    );
  }
}
