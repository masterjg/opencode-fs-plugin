import type { ProcagePolicyDocument } from './procage-policy-document.js';

/** Validates preset JSON before the command policy builder mutates it. */
export interface ProcagePolicyDocumentGuarding {
  readonly isPolicyDocument: (value: unknown) => value is ProcagePolicyDocument;
}
