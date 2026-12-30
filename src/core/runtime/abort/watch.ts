/**
 * Active abort listener registered for one caged child run.
 */
export interface Watch {
  readonly aborted: () => boolean;
  readonly stop: () => void;
}
