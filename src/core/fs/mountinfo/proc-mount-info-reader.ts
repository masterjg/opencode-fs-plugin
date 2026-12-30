import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

const MOUNTINFO_PATH = '/proc/self/mountinfo';

/**
 * Runtime-backed reader for /proc/self/mountinfo with errno normalization.
 */
export class ProcMountInfoReader {
  private readonly calls: Ro<FsCallRunner>;

  /**
   * Creates the proc mount info reader instance.
   *
   * @param errors The errors input.
   */
  public constructor(errors: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer()) {
    this.calls = new ErrorMappingFsCallRunner(errors);
  }

  /**
   * Reads the configured value.
   *
   * @param runtime The runtime input.
   * @returns The resulting value.
   */
  public async read(runtime: Ro<Runtime>): Promise<string> {
    return await this.calls.run(
      async (): Promise<string> => await runtime.fs.readFile(MOUNTINFO_PATH, 'utf8'),
    );
  }
}
