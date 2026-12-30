/**
 * Accounting summary for one completed pipe stage.
 */
export interface Summary {
  readonly bytesIn: number;
  readonly bytesOut: number;
  readonly exitCode: number;
  readonly tool: string;
}
