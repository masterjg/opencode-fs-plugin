/** Parsed sed substitution command. */
export interface SedSubstitution {
  readonly global: boolean;
  readonly pattern: RegExp;
  readonly print: boolean;
  readonly replacement: string;
}
