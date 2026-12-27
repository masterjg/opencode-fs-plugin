import * as path from 'node:path';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/runtime-file-metadata-reader.js';
import type { Stats } from 'node:fs';
import { ZERO } from '@/core/support/numbers/zero.js';

const MAX_SYMLINK_HOPS = 40;

/** Expands readlink targets for raw, existing, and canonical modes. */
export class ReadLinkTarget {
  private readonly errors: Ro<ErrorNormalizer>;

  private readonly maxSymlinks: number = MAX_SYMLINK_HOPS;

  private readonly metadata: Ro<RuntimeFileMetadataReader>;

  private readonly runtime: Ro<Runtime>;

  public constructor(runtime: Ro<Runtime>) {
    const errors: ErrorNormalizer = new ErrnoErrorNormalizer();
    this.errors = errors;
    this.runtime = runtime;
    this.metadata = new RuntimeFileMetadataReader({
      errors,
      runtime,
    });
  }

  public async canonical(ctx: Ro<RunContext>, full: string, requested: string): Promise<string> {
    try {
      return await this.runtime.fs.realpath(full);
    } catch (error: unknown) {
      if (!this.errors.isMissing(error)) {
        throw this.errors.from(error);
      }
    }
    const parent: ResolvedTarget = await ctx.sandbox.resolveParent(requested);
    return await this.dangling(
      requested,
      path.join(parent.full, path.basename(full)),
      ZERO,
    );
  }

  public async existing(full: string, requested: string): Promise<string> {
    return await this.metadata.realpathOr(
      full,
      (): FsError => new FsError(`Not found: "${requested}"`, 'not-found'),
    );
  }

  public async raw(full: string, requested: string): Promise<string> {
    try {
      return await this.runtime.fs.readlink(full);
    } catch (error: unknown) {
      if (this.errors.code(error) === 'EINVAL') {
        throw new FsError(`"${requested}" is not a symbolic link.`, 'not-file');
      }
      throw this.errors.from(error);
    }
  }

  private async dangling(requested: string, current: string, depth: number): Promise<string> {
    if (depth >= this.maxSymlinks) {
      throw new FsError(`Too many symbolic links: "${requested}".`, 'io');
    }
    const stats: Stats | undefined = await this.metadata.optionalLstat(current);
    if (!(stats?.isSymbolicLink() ?? false)) {
      return current;
    }
    const link: string = await this.readlinkAt(current);
    return await this.dangling(
      requested,
      path.resolve(path.dirname(current), link),
      depth + ONE,
    );
  }

  private async readlinkAt(current: string): Promise<string> {
    try {
      return await this.runtime.fs.readlink(current);
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
