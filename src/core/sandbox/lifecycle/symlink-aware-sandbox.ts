import * as path from 'node:path';
import type { Dirent, Stats } from 'node:fs';
import { ErrorMappingMetadataReader } from '@/core/sandbox/targets/error-mapping-metadata-reader.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import { LexicalSandboxPathOperations } from '@/core/sandbox/targets/lexical-sandbox-path-operations.js';
import { RealpathExistingAncestorResolver } from '@/core/sandbox/targets/realpath-existing-ancestor-resolver.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Context as SandboxContext } from '@/core/sandbox/lifecycle/context.js';

import type { ResolveOptions as SandboxResolveOptions } from '@/core/sandbox/workspace/resolve-options.js';

import { SymlinkAwareTargetResolver } from '@/core/sandbox/targets/symlink-aware-target-resolver.js';

const CRITICAL_PATHS: ReadonlySet<string> = new Set(
  '/ /bin /boot /dev /etc /home /lib /lib64 /proc /root /run /sbin /sys /usr /var'.split(' '),
);

/** Symlink-aware sandbox enforcing lexical and realpath containment. */
export class SymlinkAwareSandbox implements Sandbox {
  public readonly lexicalRoot: string;

  public readonly root: string;

  public readonly rootSep: string;

  private readonly context: Ro<SandboxContext>;

  private readonly metadataReader: ErrorMappingMetadataReader;

  private readonly pathOps: LexicalSandboxPathOperations;

  private readonly targetResolver: SymlinkAwareTargetResolver;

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
    this.pathOps = new LexicalSandboxPathOperations();
    this.metadataReader = new ErrorMappingMetadataReader(errors);
    this.targetResolver = new SymlinkAwareTargetResolver(
      this.pathOps,
      new RealpathExistingAncestorResolver(),
      this.metadataReader,
    );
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
    return this.pathOps.boundary(full, kind);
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
    return this.pathOps.contains(this, candidate);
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

  public async resolveExisting(
    target: string,
    options: Ro<SandboxResolveOptions> = {},
  ): Promise<ResolvedTarget> {
    return await this.targetResolver.resolveExisting(
      this.context,
      target,
      options,
    );
  }

  public async resolveFollow(target: string): Promise<ResolvedTarget> {
    return await this.targetResolver.resolveFollow(this.context, target);
  }

  public async resolveForCreate(target: string): Promise<ResolvedTarget> {
    return await this.targetResolver.resolveForCreate(this.context, target);
  }

  public async resolveForWrite(target: string): Promise<ResolvedTarget> {
    return await this.targetResolver.resolveForWrite(this.context, target);
  }

  public async resolveParent(target: string): Promise<ResolvedTarget> {
    return await this.targetResolver.resolveParent(this.context, target);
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
    return await this.metadataReader.read(
      call,
      full,
      shown,
    );
  }
}
