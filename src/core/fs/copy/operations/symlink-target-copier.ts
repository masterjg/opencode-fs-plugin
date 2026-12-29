
import type { Normalizer as ErrorNormalizer } from '../../../support/errors/normalizer.js';
import type { FsCallRunner } from '../../paths/operations/fs-call-runner.js';
import type { LinkJob } from '../entries/link-job.js';
import { ONE } from '../../../support/numbers/digits/one.js';
import type { Ro } from '../../../support/readonly/ro.js';
import type { Runtime } from '../../../runtime/runtime.js';
import type { RuntimeParentDirectoryEnsurer } from './runtime-parent-directory-ensurer.js';
import { ZERO } from '../../../support/numbers/digits/zero.js';

/** Copies symbolic links by recreating their targets and handling existing links. */
export class SymlinkTargetCopier {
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

/** Collaborators required by the symbolic-link target copier. */
interface SymlinkTargetCopierDependencies {
  readonly calls: Ro<FsCallRunner>;
  readonly ensureParent: Ro<RuntimeParentDirectoryEnsurer>;
  readonly errors: Ro<ErrorNormalizer>;
  readonly runtime: Ro<Runtime>;
}
