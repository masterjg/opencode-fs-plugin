import type { Input as GrepInput } from '@/tools/search/grep/input.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Resolved search options shared by every grep buffer.
 */
export interface Options {
  readonly after: number;
  readonly before: number;
  readonly input: Ro<GrepInput>;
  readonly maxCount: number | undefined;
  readonly regex: RegExp;
  readonly showName: boolean;
  readonly summary: boolean;
}
