import type { Buf } from '@/core/support/readonly/buf.js';
import type { DiffInput } from './diff-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Detects binary data, normalizes text, and creates unified patches. */
export interface TextDiffer {
  readonly looksBinary: (leftBody: Buf, rightBody: Buf) => boolean;
  readonly normalize: (text: string, input: Ro<DiffInput>) => string;
  readonly patch: (
    left: string,
    right: string,
    oldText: string,
    newText: string,
    unified: number,
  ) => string;
}
