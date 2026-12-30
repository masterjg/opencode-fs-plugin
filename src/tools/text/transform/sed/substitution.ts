/**
 * Parsed sed substitution command.
 */
export interface Substitution {
  readonly global: boolean;
  readonly pattern: RegExp;
  readonly print: boolean;
  readonly replacement: string;
}
