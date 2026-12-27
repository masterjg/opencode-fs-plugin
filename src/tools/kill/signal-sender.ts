/** Delivers signals to target process ids. */
export interface SignalSender {
  readonly send: (pid: number, signal: NodeJS.Signals) => void;
}
