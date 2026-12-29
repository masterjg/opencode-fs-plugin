/** Synthetic process seed for proc runtime fixtures. */
export interface ProcSeed {
  readonly cmdline?: string;
  readonly comm: string;
  readonly noStats?: boolean;
  readonly pid: number;
  readonly ppid?: number;
  readonly rssPages?: number;
  readonly startTime?: number;
  readonly state?: string;
  readonly threads?: number;
  readonly uid?: number;
}
