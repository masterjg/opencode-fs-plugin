import type { CollectedTextInput } from './collected-text-input.js';
import type { TextInputReading } from './text-input-reading.js';

/** Reads and buffers all bytes from resolved text-tool input. */
export type TextInputCollector = TextInputReading<CollectedTextInput>;
