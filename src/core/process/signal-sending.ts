/** Delivers signals to target process ids. */
export interface SignalSending {
  readonly send: (pid: number, signal: NodeJS.Signals) => void;
}
