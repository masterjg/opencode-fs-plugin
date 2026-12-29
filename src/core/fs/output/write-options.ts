import type { Ro } from '../../support/readonly/ro.js';

/** Options controlling safe output-file creation and writing. */
export interface OutputWriteOptions {
  readonly append?: boolean;
  readonly finalMode?: number;
  readonly mode?: number;
  readonly signal?: Ro<AbortSignal>;
}
