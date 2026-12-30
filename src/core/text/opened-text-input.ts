import type { InputTarget } from '@/core/sandbox/targets/input-target.js';

/**
 * Stream and resolved targets opened for one text-tool input.
 */
export interface OpenedTextInput {
  readonly stream: AsyncIterable<Buffer>;
  readonly targets: readonly InputTarget[];
}
