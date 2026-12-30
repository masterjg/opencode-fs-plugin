/**
 * Snapshot of one Linux process parsed from /proc.
 */
export interface ProcessInfo {
  readonly comm: string;
  readonly command: string;
  readonly pid: number;
  readonly ppid: number;
  readonly rssBytes: number;
  readonly startTime: number;
  readonly state: string;
  readonly threads: number;
  readonly uid: number;
}
