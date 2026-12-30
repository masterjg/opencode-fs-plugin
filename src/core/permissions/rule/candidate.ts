/**
 * Untrusted host permission rule entry validated by the rules reader.
 */
export interface Candidate {
  readonly action?: string;
  readonly effect?: string;
  readonly resource?: string;
}
