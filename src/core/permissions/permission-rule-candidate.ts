/** Untrusted host permission rule entry validated by the rules reader. */
export interface PermissionRuleCandidate {
  readonly action?: string;
  readonly effect?: string;
  readonly resource?: string;
}
