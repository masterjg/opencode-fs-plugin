/** Enforces background job admission limits. */
export interface JobAdmissionPolicy {
  readonly assertCapacity: (runningCount: number) => void;
}
