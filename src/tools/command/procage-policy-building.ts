import type { CagedInput } from './caged-input.js';
import type { ProcagePolicyDocument } from './procage-policy-document.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Builds the modified procage policy document for one command attempt. */
export interface ProcagePolicyBuilding {
  readonly build: (input: Ro<CagedInput>, presetJson: unknown) => ProcagePolicyDocument;
}
