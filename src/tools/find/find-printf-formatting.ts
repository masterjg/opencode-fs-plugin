import type { FindMatchView } from './find-match-view.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Formats one find match using a GNU printf template. */
export interface FindPrintfFormatting {
  readonly format: (view: Ro<FindMatchView>, format: string) => Promise<string>;
}
