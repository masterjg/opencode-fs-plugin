/** Accounting summary for one completed pipe stage. */
export interface PipeStageSummary {
  readonly bytesIn: number;
  readonly bytesOut: number;
  readonly exitCode: number;
  readonly tool: string;
}
