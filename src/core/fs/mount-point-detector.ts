import * as path from 'node:path';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Stats } from 'node:fs';

/**
 * Detects mount points by comparing a path device id with its parent.
 */
export class MountPointDetector {
  private readonly nodePath: typeof path = path;

  private readonly runner: FsCallRunner;

  /**
   * Creates a detector with error mapping for stat calls.
   *
   * @param errors The errors input.
   */
  public constructor(errors: Ro<ErrorNormalizer>) {
    this.runner = new ErrorMappingFsCallRunner(errors);
  }

  /**
   * Reports whether a path is a filesystem root or differs in device from its parent.
   *
   * @param full The full input.
   * @param runtime The runtime input.
   * @returns The resulting value.
   */
  public async isMountPoint(full: string, runtime: Ro<Runtime>): Promise<boolean> {
    if (full === this.nodePath.parse(full).root) {
      return true;
    }
    const parentPath: string = this.nodePath.dirname(full);
    const [stats, parent]: [Stats, Stats] = await Promise.all([
      this.stat(full, runtime),
      this.stat(parentPath, runtime),
    ]);
    return stats.dev !== parent.dev;
  }

  /**
   * Stats one path with mapped filesystem errors.
   *
   * @param full The full input.
   * @param runtime The runtime input.
   * @returns The resulting value.
   */
  private async stat(full: string, runtime: Ro<Runtime>): Promise<Stats> {
    return await this.runner.run(async (): Promise<Stats> => await runtime.fs.stat(full));
  }
}
