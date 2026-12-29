/** Active abort listener registered for one caged child run. */
export interface AbortWatch {
  readonly aborted: () => boolean;
  readonly stop: () => void;
}
