/**
 * Effective permission rule shape exposed by the host.
 */
export interface Rule {
  readonly action: string;
  readonly effect: 'allow' | 'ask' | 'deny';
  readonly resource: string;
}
