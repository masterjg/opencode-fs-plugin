import { Digits } from '@/core/support/numbers/digits.js';
import type { FsCallRunner } from '../../fs/paths/operations/fs-call-runner.js';
import type { Status as JobStatus } from './status.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../../runtime/runtime.js';
import type { SymlinkSafeJobDirectoryPreparer } from './symlink-safe-job-directory-preparer.js';

const OCTAL_600 = 0o600;

/** Atomic job status store writing private temporary files before rename. */
export class AtomicJobStore {
  public readonly directory: string;

  private readonly dependencies: Ro<AtomicJobStoreDependencies>;

  public constructor(dependencies: Ro<AtomicJobStoreDependencies>) {
    this.dependencies = dependencies;
    this.directory = dependencies.directory;
  }

  public async remove(statusPath: string): Promise<void> {
    await this.dependencies.calls.run(async (): Promise<void> => {
      await this.dependencies.runtime.fs.rm(statusPath, { force: true });
    });
  }

  public async write(
    status: Ro<JobStatus> & { readonly hasResult?: boolean },
  ): Promise<void> {
    await this.dependencies.preparer.prepare(this.directory);
    const suffix: string = this.dependencies.runtime.randomBytes(Digits.six).toString('hex');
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
        mode: OCTAL_600,
      });
      await this.dependencies.runtime.fs.chmod(temp, OCTAL_600);
      await this.dependencies.runtime.fs.rename(temp, status.statusPath);
    });
  }
}

/** Collaborators required by the atomic job status store. */
interface AtomicJobStoreDependencies {
  readonly calls: Ro<FsCallRunner>;
  readonly directory: string;
  readonly preparer: Ro<SymlinkSafeJobDirectoryPreparer>;
  readonly runtime: Ro<Runtime>;
}
