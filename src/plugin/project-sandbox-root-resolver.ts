import { Digits } from '@/core/support/numbers/digits.js';
import { FsError } from '../core/support/errors/fs-error.js';
import type { Ro } from '../core/support/readonly/ro.js';
import type { RootContext } from './root-context.js';
import type { SandboxRootResolver } from './sandbox-root-resolver.js';

/** Resolves the canonical project root, falling back to the location directory. */
export class ProjectSandboxRootResolver implements SandboxRootResolver {
  private readonly zero: number = Digits.zero;

  public resolve(context: Ro<RootContext>): string {
    let raw: string = context.location.project.canonical;
    if (raw.length === this.zero) {
      raw = context.location.directory;
    }
    if (raw.length === this.zero) {
      throw new FsError('opencode-fs-plugin: could not determine a sandbox root.', 'empty');
    }
    return raw;
  }
}
