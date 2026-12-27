import type { Ro } from '@/core/support/readonly/ro.js';
import type { TextLine } from '@/tools/shared/text/text-line.js';
import type { UniqInput } from './uniq-input.js';

/** Deduplicates adjacent text lines according to uniq options. */
export interface UniqDeduper {
  readonly dedupe: (
    input: Ro<UniqInput>,
    stream: Ro<AsyncIterable<TextLine>>,
  ) => Promise<string[]>;
}
