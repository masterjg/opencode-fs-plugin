import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/error-mapping-fs-call-runner.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { FsCallRunner } from '@/core/fs/paths/fs-call-runner.js';
import type { MountInfoReader } from '@/tools/shared/mountinfo/mount-info-reader.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

const MOUNTINFO_PATH = '/proc/self/mountinfo';

/** Runtime-backed reader for /proc/self/mountinfo with errno normalization. */
export class ProcMountInfoReader implements MountInfoReader {
  private readonly calls: Ro<FsCallRunner>;

  public constructor(errors: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer()) {
    this.calls = new ErrorMappingFsCallRunner(errors);
  }

  public async read(runtime: Ro<Runtime>): Promise<string> {
    return await this.calls.run(
      async (): Promise<string> => await runtime.fs.readFile(MOUNTINFO_PATH, 'utf8'),
    );
  }
}
