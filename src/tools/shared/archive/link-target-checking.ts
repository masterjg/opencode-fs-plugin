/** Validates archive symlink targets against traversal escapes. */
export interface LinkTargetChecking {
  readonly check: (linkname: string) => void;
}
