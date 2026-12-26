import type { ProjectRootLocator } from './project-root-locator.js';
import { projectRootOf } from './project-root-of.js';
import type { Ro } from '../support/readonly/ro.js';
import type { Runtime } from '../runtime/runtime.js';

/** Finds project roots by scanning parent directories for VCS markers. */
export class DefaultProjectRootLocator implements ProjectRootLocator {
  private readonly runtime: Ro<Runtime>;

  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }

  public async find(directory: string): Promise<string> {
    return await projectRootOf(this.runtime, directory);
  }
}
