import type { MountInfo } from './mount-info.js';

/** Parses one /proc/self/mountinfo line. */
export interface MountInfoParser {
  readonly parse: (line: string) => MountInfo;
}
