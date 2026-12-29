import * as path from 'node:path';
import type { Limiter as CopyLimiter } from '@/core/fs/copy/policy/limiter.js';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

/** Creates missing parent directories through the runtime and call runner. */
export class RuntimeParentDirectoryEnsurer {
  private readonly dependencies: Ro<RuntimeParentDirectoryEnsurerDependencies>;

  public constructor(dependencies: Ro<RuntimeParentDirectoryEnsurerDependencies>) {
    this.dependencies = dependencies;
  }

  public async ensureDirectory(directory: string, limit?: Ro<CopyLimiter>): Promise<void> {
    if (typeof limit === 'undefined') {
      await this.createDirectory(directory);
      return;
    }
    await limit.run(async (): Promise<void> => {
      await this.createDirectory(directory);
    });
  }

  public async ensureParent(dest: string, limit?: Ro<CopyLimiter>): Promise<void> {
    await this.ensureDirectory(path.dirname(dest), limit);
  }

  private async createDirectory(directory: string): Promise<void> {
    await this.dependencies.calls.run(async (): Promise<void> => {
      await this.dependencies.runtime.fs.mkdir(directory, { recursive: true });
    });
  }
}

/** Collaborators required by the runtime parent-directory ensurer. */
interface RuntimeParentDirectoryEnsurerDependencies {
  readonly calls: Ro<FsCallRunner>;
  readonly runtime: Ro<Runtime>;
}
