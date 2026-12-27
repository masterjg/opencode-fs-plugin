import type { CagedInput } from './caged-input.js';
import type { PolicyDocument } from './policy-document.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Builds the modified procage policy document for one command attempt. */
export interface PolicyBuilder {
  readonly build: (input: Ro<CagedInput>, presetJson: unknown) => PolicyDocument;
}
