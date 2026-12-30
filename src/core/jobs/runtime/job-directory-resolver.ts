import * as path from 'node:path';
import { RuntimeService } from '@/core/runtime/runtime-service.js';

/**
 * Resolves explicit or runtime-temporary background job directories.
 */
export class JobDirectoryResolver extends RuntimeService {
  /**
   * Resolves the configured value.
   *
   * @param configured The configured input.
   * @returns The resulting value.
   */
  public resolve(configured?: string): string {
    if (typeof configured !== 'undefined') {
      return configured;
    }
    return path.join(
      this.runtime.tmpdir(),
      'opencode',
      'fs-jobs',
      String(process.pid),
    );
  }
}
