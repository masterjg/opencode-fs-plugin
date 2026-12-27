/** Validates that kill targets are safe process ids. */
export interface KillTargetPolicy {
  readonly validate: (pids: readonly number[]) => void;
}
