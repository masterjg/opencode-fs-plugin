import type { Ro } from '@/core/support/readonly/ro.js';
import type { TextLine } from './text-line.js';

/** Renders decoded line records into collected output rows. */
export interface TextLineMapper {
  readonly map: (
    stream: Ro<AsyncIterable<TextLine>>,
    render: (line: Ro<TextLine>) => string | readonly string[],
  ) => Promise<string[]>;
}
