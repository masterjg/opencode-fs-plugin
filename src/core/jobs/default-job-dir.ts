import * as path from 'node:path';
import type { JobDirectoryResolver } from './job-directory-resolver.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';

/** Resolves explicit or runtime-temporary background job directories. */
export class RuntimeJobDirectoryResolver extends RuntimeService implements JobDirectoryResolver {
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
