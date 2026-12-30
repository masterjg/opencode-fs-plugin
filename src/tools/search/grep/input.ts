import type { PathInput } from '@/core/input/path-input.js';

/**
 * Validated input for the grep tool.
 */
export interface Input extends PathInput {
  readonly after?: number;
  readonly before?: number;
  readonly context?: number;
  readonly count?: boolean;
  readonly exclude?: readonly string[];
  readonly extended?: boolean;
  readonly filesWithMatches?: boolean;
  readonly filesWithoutMatch?: boolean;
  readonly fixed?: boolean;
  readonly ignoreCase?: boolean;
  readonly include?: readonly string[];
  readonly invert?: boolean;
  readonly limit?: number;
  readonly line?: boolean;
  readonly lineNumbers?: boolean;
  readonly maxCount?: number;
  readonly noFilename?: boolean;
  readonly noMessages?: boolean;
  readonly onlyMatching?: boolean;
  readonly pattern: string;
  readonly recursive?: boolean;
  readonly withFilename?: boolean;
  readonly word?: boolean;
}
