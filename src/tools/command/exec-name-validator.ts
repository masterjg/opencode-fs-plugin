/** Checks that a command is a bare executable name without shell syntax. */
export interface ExecNameValidator {
  readonly isSafe: (value: string) => boolean;
}
