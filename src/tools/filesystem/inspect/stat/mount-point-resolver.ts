import type { MountInfo } from '@/core/fs/mountinfo/mount-info.js';
import { Resolver as MountInfoResolver } from '@/core/fs/mountinfo/resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

const ROOT = '/';

/**
 * Resolves the best matching mount point for stat paths from mountinfo.
 */
export class MountPointResolver {
  private readonly mounts: MountInfoResolver = new MountInfoResolver();

  /**
   * Returns the longest mount point containing the path.
   *
   * @param runtime The runtime input.
   * @param full The full input.
   * @returns The resulting value.
   */
  public async resolve(runtime: Ro<Runtime>, full: string): Promise<string> {
    const mount: MountInfo | undefined = await this.mounts.resolve(runtime, full);
    return mount?.target ?? ROOT;
  }
}
