import type { CodedError } from '../../../support/errors/coded-error.js';
import type { Normalizer as ErrorNormalizer } from '../../../support/errors/normalizer.js';
import type { FileMetadataReader } from './file-metadata-reader.js';
import { FsError } from '../../../support/errors/fs-error.js';
import type { FsErrorCode } from '../../../support/errors/fs-error-code.js';
import { NO_VALUE } from '../../../support/no-value.js';
import type { Gate as PermissionGate } from '../../../permissions/gate/gate.js';
import type { Ro } from '../../../support/readonly/ro.js';
import type { Runtime } from '../../../runtime/runtime.js';
import type { Sandbox } from '../../../sandbox/lifecycle/sandbox.js';
import type { Stats } from 'node:fs';

const BOUNDARY_KIND = 'file';
const MISSING_CODE: FsErrorCode = 'not-found';

/** Runtime-backed reader for path existence, metadata, and link facts. */
export class RuntimeFileMetadataReader implements FileMetadataReader {
  private readonly boundaryKind: 'file' = BOUNDARY_KIND;

  private readonly dependencies: Ro<FileMetadataReaderDependencies>;

  private readonly missingCode: FsErrorCode = MISSING_CODE;

  public constructor(dependencies: Ro<FileMetadataReaderDependencies>) {
    this.dependencies = dependencies;
  }

  public async exists(full: string): Promise<boolean> {
    return typeof await this.optionalLstat(full) !== 'undefined';
  }

  public async optionalLstat(target: string): Promise<Stats | undefined> {
    return await this.readOptional(async (): Promise<Stats> => await this.dependencies.runtime.fs.lstat(
      target,
    ));
  }

  public async pathExists(target: string): Promise<boolean> {
    try {
      await this.dependencies.runtime.fs.lstat(target);
      return true;
    } catch {
      return false;
    }
  }

  public async realpathOr(target: string, missing: () => CodedError): Promise<string> {
    const real: string | undefined = await this.readOptional(
      async (): Promise<string> => await this.dependencies.runtime.fs.realpath(target),
    );
    if (typeof real === 'undefined') {
      throw missing();
    }
    return real;
  }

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

/** Collaborators required by the runtime file-metadata reader. */
interface FileMetadataReaderDependencies {
  readonly errors: Ro<ErrorNormalizer>;
  readonly runtime: Ro<Runtime>;
}
