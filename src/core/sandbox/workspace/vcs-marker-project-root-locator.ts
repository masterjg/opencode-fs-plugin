import * as path from 'node:path';
import type { ProjectRootLocator } from '@/core/sandbox/workspace/project-root-locator.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';

const PROJECT_MARKERS: readonly string[] = ['.git', '.hg'];

/**
 * Finds project roots by scanning parent directories for VCS markers.
 */
export class VcsMarkerProjectRootLocator extends RuntimeService implements ProjectRootLocator {
  private readonly markers: readonly string[] = PROJECT_MARKERS;

  /**
   * Finds the configured value.
   *
   * @param directory The directory input.
   * @returns The resulting value.
   */
  public async find(directory: string): Promise<string> {
    return await this.search(directory, directory);
  }

  /**
   * Checks the project marker condition.
   *
   * @param dir The dir input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the search operation.
   *
   * @param directory The directory input.
   * @param current The current input.
   * @returns The resulting value.
   */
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
