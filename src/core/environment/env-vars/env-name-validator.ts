/** Validates shell environment variable names. */
export interface EnvNameValidator {
  readonly isValid: (name: string) => boolean;
}
