import type { CollectedTextInput } from '../collected-text-input.js';
import type { Reading as TextInputReading } from './reading.js';

/** Reads and buffers all bytes from resolved text-tool input. */
export type Collector = TextInputReading<CollectedTextInput>;
