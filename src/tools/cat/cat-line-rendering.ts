import type { CatInput } from './cat-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TextLine } from '@/tools/shared/text/text-line.js';

/** Renders decoded cat input lines into output rows. */
export interface CatLineRendering {
  readonly render: (
    stream: Ro<AsyncIterable<TextLine>>,
    input: Ro<CatInput>,
  ) => Promise<string[]>;
}
