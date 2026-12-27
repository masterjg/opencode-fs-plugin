import * as path from 'node:path';
import type { JobDirectoryResolver } from './job-directory-resolver.js';
import type { Ro } from '../support/readonly/ro.js';
import type { Runtime } from '../runtime/runtime.js';

/** Resolves explicit or runtime-temporary background job directories. */
export class RuntimeJobDirectoryResolver implements JobDirectoryResolver {
  private readonly runtime: Ro<Runtime>;

  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }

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
