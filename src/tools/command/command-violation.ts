/** One sandbox violation normalized for command result reporting. */
export interface CommandViolation {
  readonly deniedBy: string;
  readonly kind: string;
  readonly message: string;
  readonly operation: string;
  readonly pid: number;
  readonly process: string;
  readonly repeats: number;
  readonly target: string | null;
}
