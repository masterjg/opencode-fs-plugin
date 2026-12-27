import type { LinkCopier } from './link-copier.js';
import type { LinkJob } from './link-job.js';
import { ONE } from '../../support/numbers/one.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SymlinkTargetCopierDependencies } from './symlink-target-copier-dependencies.js';
import { ZERO } from '../../support/numbers/zero.js';

/** Copies symbolic links by recreating their targets and handling existing links. */
export class SymlinkTargetCopier implements LinkCopier {
  private readonly dependencies: Ro<SymlinkTargetCopierDependencies>;

  public constructor(dependencies: Ro<SymlinkTargetCopierDependencies>) {
    this.dependencies = dependencies;
  }

  public async copyLink(job: Ro<LinkJob>): Promise<number> {
    const target: string = await job.limit.run(async (): Promise<string> => await this.dependencies.calls.run(
      async (): Promise<string> => await this.dependencies.runtime.fs.readlink(job.src),
    ));
    await this.dependencies.ensureParent.ensureParent(job.dest, job.limit);
    if (await this.attemptSymlink(job, target)) {
      return ONE;
    }
    return ZERO;
  }

  private async attemptSymlink(job: Ro<LinkJob>, target: string): Promise<boolean> {
    try {
      await job.limit.run(async (): Promise<void> => {
        await this.dependencies.runtime.fs.symlink(target, job.dest);
      });
      return true;
    } catch (error: unknown) {
      return await this.handleExistingLink(
        job,
        target,
        error,
      );
    }
  }

  private async handleExistingLink(
    job: Ro<LinkJob>,
    target: string,
    error: unknown,
  ): Promise<boolean> {
    if (this.dependencies.errors.code(error) !== 'EEXIST') {
      throw this.dependencies.errors.from(error);
    }
    if (job.options.noClobber ?? false) {
      job.options.onSkip?.();
      return false;
    }
    await job.limit.run(async (): Promise<void> => {
      await this.dependencies.calls.run(async (): Promise<void> => {
        await this.dependencies.runtime.fs.unlink(job.dest);
      });
    });
    await job.limit.run(async (): Promise<void> => {
      await this.dependencies.calls.run(async (): Promise<void> => {
        await this.dependencies.runtime.fs.symlink(target, job.dest);
      });
    });
    return true;
  }
}
