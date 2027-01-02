/**
 * Tracks permission asks that are currently waiting for an answer, so
 * wall-clock budgets can pause while a prompt is unanswered.
 */
export interface PendingAsks {
  readonly asking: boolean;
  readonly run: <T>(task: () => Promise<T>) => Promise<T>;
  readonly subscribe: (listener: (asking: boolean) => void) => () => void;
}
