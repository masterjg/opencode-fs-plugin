/** Accounting summary for one completed pipe stage. */
export interface StageSummary {
  readonly bytesIn: number;
  readonly bytesOut: number;
  readonly exitCode: number;
  readonly tool: string;
}
