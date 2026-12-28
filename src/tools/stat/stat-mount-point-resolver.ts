import type { MountInfo } from '@/core/fs/mountinfo/mount-info.js';
import { MountInfoResolver } from '@/core/fs/mountinfo/mount-info-resolver.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

const ROOT = '/';

/** Resolves the best matching mount point for stat paths from mountinfo. */
export class StatMountPointResolver {
  private readonly mounts: MountInfoResolver = new MountInfoResolver();

  /** Returns the longest mount point containing the path. */
  public async resolve(runtime: Ro<Runtime>, full: string): Promise<string> {
    const mount: MountInfo | undefined = await this.mounts.resolve(runtime, full);
    return mount?.target ?? ROOT;
  }
}
