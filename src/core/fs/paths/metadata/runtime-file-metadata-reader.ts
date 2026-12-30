import type { CodedError } from '@/core/errors/coded-error.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { FileMetadataReader } from '@/core/fs/paths/metadata/file-metadata-reader.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { FsErrorCode } from '@/core/errors/fs-error-code.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Stats } from 'node:fs';

const BOUNDARY_KIND = 'file';

const MISSING_CODE: FsErrorCode = 'not-found';

/**
 * Runtime-backed reader for path existence, metadata, and link facts.
 */
export class RuntimeFileMetadataReader implements FileMetadataReader {
  private readonly boundaryKind: 'file' = BOUNDARY_KIND;

  private readonly dependencies: Ro<FileMetadataReaderDependencies>;

  private readonly missingCode: FsErrorCode = MISSING_CODE;

  /**
   * Creates the runtime file metadata reader instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<FileMetadataReaderDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Handles the exists operation.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  public async exists(full: string): Promise<boolean> {
    return typeof await this.optionalLstat(full) !== 'undefined';
  }

  /**
   * Handles the optional lstat operation.
   *
   * @param target The target input.
   * @returns The resulting value.
   */
  public async optionalLstat(target: string): Promise<Stats | undefined> {
    return await this.readOptional(async (): Promise<Stats> => await this.dependencies.runtime.fs.lstat(
      target,
    ));
  }

  /**
   * Handles the path exists operation.
   *
   * @param target The target input.
   * @returns The resulting value.
   */
  public async pathExists(target: string): Promise<boolean> {
    try {
      await this.dependencies.runtime.fs.lstat(target);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Handles the realpath or operation.
   *
   * @param target The target input.
   * @param missing The missing input.
   * @returns The resulting value.
   */
  public async realpathOr(target: string, missing: () => CodedError): Promise<string> {
    const real: string | undefined = await this.readOptional(
      async (): Promise<string> => await this.dependencies.runtime.fs.realpath(target),
    );
    if (typeof real === 'undefined') {
      throw missing();
    }
    return real;
  }

  /**
   * Handles the reference stats operation.
   *
   * @param sandbox The sandbox input.
   * @param permission The permission input.
   * @param reference The reference input.
   * @returns The resulting value.
   */
  public async referenceStats(
    sandbox: Ro<Sandbox>,
    permission: Ro<PermissionGate>,
    reference: string,
  ): Promise<Stats> {
    const target = await sandbox.resolveFollow(reference);
    await permission.assert([{
      boundary: sandbox.boundaryFor(target.full, this.boundaryKind),
      target,
    }]);
    return await sandbox.lstat(target.full, reference);
  }

  /**
   * Handles the symlink referent operation.
   *
   * @param sandbox The sandbox input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  public async symlinkReferent(
    sandbox: Ro<Sandbox>,
    requested: string,
  ): Promise<{ readonly dev: number; readonly ino: number } | undefined> {
    try {
      const followed = await sandbox.resolveFollow(requested);
      const stats: Stats = await sandbox.stat(followed.full, requested);
      return {
        dev: stats.dev,
        ino: stats.ino,
      };
    } catch (error: unknown) {
      if (FsError.is(error) && error.code === this.missingCode) {
        return NO_VALUE;
      }
      throw error;
    }
  }

  /**
   * Reads the optional.
   *
   * @param call The call input.
   * @returns The resulting value.
   */
  private async readOptional<T>(call: () => Promise<T>): Promise<T | undefined> {
    try {
      return await call();
    } catch (error: unknown) {
      if (this.dependencies.errors.isMissing(error)) {
        return NO_VALUE;
      }
      throw this.dependencies.errors.from(error, 'access');
    }
  }
}

/**
 * Collaborators required by the runtime file-metadata reader.
 */
interface FileMetadataReaderDependencies {
  readonly errors: Ro<ErrorNormalizer>;
  readonly runtime: Ro<Runtime>;
}
