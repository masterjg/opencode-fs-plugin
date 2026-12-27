/** Guards job tool work by mapping thrown failures. */
export interface JobExecutionGuard {
  readonly guard: <T>(task: () => Promise<T>) => Promise<T>;
}
