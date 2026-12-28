import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

/** Detects whether a resolved path is a mount point. */
export interface MountPointDetecting {
  readonly isMountPoint: (full: string, runtime: Ro<Runtime>) => Promise<boolean>;
}
