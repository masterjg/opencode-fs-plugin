import type { PolicyDocument } from './policy-document.js';

/** Validates preset JSON before the command policy builder mutates it. */
export interface PolicyDocumentGuard {
  readonly isPolicyDocument: (value: unknown) => value is PolicyDocument;
}
