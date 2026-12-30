import * as path from 'node:path';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeFileMetadataReader } from '@/core/fs/paths/metadata/runtime-file-metadata-reader.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Stats } from 'node:fs';

const MAX_SYMLINK_HOPS = 40;

/**
 * Expands readlink targets for raw, existing, and canonical modes.
 */
export class Target extends RuntimeService {
  private readonly errors: Ro<ErrorNormalizer>;

  private readonly maxSymlinks: number = MAX_SYMLINK_HOPS;

  private readonly metadata: Ro<RuntimeFileMetadataReader>;

  /**
   * Creates a target expander backed by the supplied runtime.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    super(runtime);
    this.errors = new ErrnoErrorNormalizer();
    this.metadata = new RuntimeFileMetadataReader({
      errors: this.errors,
      runtime,
    });
  }

  /**
   * Handles the canonical operation.
   *
   * @param ctx The ctx input.
   * @param full The full input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  public async canonical(ctx: Ro<RunContext>, full: string, requested: string): Promise<string> {
    const real: string | undefined = await this.realpath(full);
    if (typeof real !== 'undefined') {
      return real;
    }
    const parent: ResolvedTarget = await ctx.sandbox.resolveParent(requested);
    return await this.dangling(
      requested,
      path.join(parent.full, path.basename(full)),
      SequenceIndexes.first,
    );
  }

  /**
   * Handles the existing operation.
   *
   * @param full The full input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  public async existing(full: string, requested: string): Promise<string> {
    return await this.metadata.realpathOr(
      full,
      (): FsError => new FsError(`Not found: "${requested}"`, 'not-found'),
    );
  }

  /**
   * Handles the raw operation.
   *
   * @param full The full input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the dangling operation.
   *
   * @param requested The requested input.
   * @param current The current input.
   * @param depth The depth input.
   * @returns The resulting value.
   */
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
      depth + SequenceIndexes.next,
    );
  }

  /**
   * Handles the readlink at operation.
   *
   * @param current The current input.
   * @returns The resulting value.
   */
  private async readlinkAt(current: string): Promise<string> {
    try {
      return await this.runtime.fs.readlink(current);
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }

  /**
   * Handles the realpath operation.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  private async realpath(full: string): Promise<string | undefined> {
    try {
      return await this.runtime.fs.realpath(full);
    } catch (error: unknown) {
      if (!this.errors.isMissing(error)) {
        throw this.errors.from(error);
      }
      return NO_VALUE;
    }
  }
}
