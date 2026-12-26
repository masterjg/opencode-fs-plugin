import * as path from 'node:path';
import type { ProjectRootLocator } from './project-root-locator.js';
import type { Ro } from '../support/readonly/ro.js';
import type { Runtime } from '../runtime/runtime.js';

const PROJECT_MARKERS: readonly string[] = ['.git', '.hg'];

/** Finds project roots by scanning parent directories for VCS markers. */
export class VcsMarkerProjectRootLocator implements ProjectRootLocator {
  private readonly markers: readonly string[] = PROJECT_MARKERS;

  private readonly runtime: Ro<Runtime>;

  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }

  public async find(directory: string): Promise<string> {
    return await this.search(directory, directory);
  }

  private async hasProjectMarker(dir: string): Promise<boolean> {
    const found: readonly boolean[] = await Promise.all(this.markers.map(
      async (marker: string): Promise<boolean> => {
        try {
          await this.runtime.fs.lstat(path.join(dir, marker));
          return true;
        } catch {
          return false;
        }
      },
    ));
    return found.some((present: boolean): boolean => present);
  }

  private async search(directory: string, current: string): Promise<string> {
    if (await this.hasProjectMarker(current)) {
      return current;
    }
    const parent: string = path.dirname(current);
    return parent === current
      ? directory
      : await this.search(
        directory,
        parent,
      );
  }
}
