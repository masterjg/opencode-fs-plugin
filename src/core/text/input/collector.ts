import type { CollectedTextInput } from '@/core/text/collected-text-input.js';
import type { Reading as TextInputReading } from '@/core/text/input/reading.js';

/**
 * Reads and buffers all bytes from resolved text-tool input.
 */
export type Collector = TextInputReading<CollectedTextInput>;
