/** Schedules and cancels background job lifecycle timers. */
export interface JobTimer {
  readonly cancel: (jobId: string) => void;
  readonly schedule: (
    jobId: string,
    delayMs: number,
    callback: () => void,
  ) => void;
}
