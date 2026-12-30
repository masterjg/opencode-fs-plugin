import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import type { Status as JobStatus } from '@/core/jobs/persistence/status.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { SymlinkSafeJobDirectoryPreparer } from '@/core/jobs/persistence/symlink-safe-job-directory-preparer.js';

const PRIVATE_FILE_MODE = 0o600;

const RANDOM_SUFFIX_BYTES = 6;

/**
 * Atomic job status store writing private temporary files before rename.
 */
export class AtomicJobStore {
  public readonly directory: string;

  private readonly dependencies: Ro<AtomicJobStoreDependencies>;

  /**
   * Creates the atomic job store instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<AtomicJobStoreDependencies>) {
    this.dependencies = dependencies;
    this.directory = dependencies.directory;
  }

  /**
   * Removes the configured value.
   *
   * @param statusPath The status path input.
   */
  public async remove(statusPath: string): Promise<void> {
    await this.dependencies.calls.run(async (): Promise<void> => {
      await this.dependencies.runtime.fs.rm(statusPath, { force: true });
    });
  }

  /**
   * Writes the configured value.
   *
   * @param status The status input.
   */
  public async write(
    status: Ro<JobStatus> & { readonly hasResult?: boolean },
  ): Promise<void> {
    await this.dependencies.preparer.prepare(this.directory);
    const suffix: string = this.dependencies.runtime.randomBytes(RANDOM_SUFFIX_BYTES).toString('hex');
    const temp: string = `${status.statusPath}.${String(process.pid)}.${suffix}.tmp`;
    const payload = {
      ...typeof status.finishedAt === 'undefined' ? {} : { finishedAt: status.finishedAt },
      ...status.hasResult ?? false ? { hasResult: true } : {},
      id: status.id,
      startedAt: status.startedAt,
      state: status.state,
      tool: status.tool,
    };
    await this.dependencies.calls.run(async (): Promise<void> => {
      await this.dependencies.runtime.fs.writeFile(temp, `${JSON.stringify(payload)}\n`, {
        encoding: 'utf8',
        flag: 'wx',
        mode: PRIVATE_FILE_MODE,
      });
      await this.dependencies.runtime.fs.chmod(temp, PRIVATE_FILE_MODE);
      await this.dependencies.runtime.fs.rename(temp, status.statusPath);
    });
  }
}

/**
 * Collaborators required by the atomic job status store.
 */
interface AtomicJobStoreDependencies {
  readonly calls: Ro<FsCallRunner>;
  readonly directory: string;
  readonly preparer: Ro<SymlinkSafeJobDirectoryPreparer>;
  readonly runtime: Ro<Runtime>;
}
