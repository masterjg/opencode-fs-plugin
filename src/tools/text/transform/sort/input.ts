import type { PathsInput } from '@/core/input/paths-input.js';

/**
 * Input for the sort tool.
 */
export interface Input extends PathsInput {
  readonly check?: boolean;
  readonly checkQuiet?: boolean;
  readonly dictionary?: boolean;
  readonly field?: number;
  readonly generalNumeric?: boolean;
  readonly humanNumeric?: boolean;
  readonly ignoreCase?: boolean;
  readonly ignoreLeadingBlanks?: boolean;
  readonly ignoreNonPrinting?: boolean;
  readonly keys?: readonly string[];
  readonly numeric?: boolean;
  readonly reverse?: boolean;
  readonly separator?: string;
  readonly stable?: boolean;
  readonly unique?: boolean;
  readonly version?: boolean;
  readonly zeroTerminated?: boolean;
}
