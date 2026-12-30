/**
 * Parsed mount entry from /proc/self/mountinfo.
 */
export interface MountInfo {
  readonly fsType: string;
  readonly options: string;
  readonly source: string;
  readonly target: string;
}
