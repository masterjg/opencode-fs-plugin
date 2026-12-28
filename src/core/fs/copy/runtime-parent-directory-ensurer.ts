import * as path from 'node:path';
import type { CopyLimiter } from './copy-limiter.js';
import type { ParentDirectoryEnsurer } from './parent-directory-ensurer.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { RuntimeParentDirectoryEnsurerDependencies } from './runtime-parent-directory-ensurer-dependencies.js';

/** Creates missing parent directories through the runtime and call runner. */
export class RuntimeParentDirectoryEnsurer implements ParentDirectoryEnsurer {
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
