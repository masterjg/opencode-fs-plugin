import type { DuInput } from '@/tools/du/du-input.js';
import type { DuOptions } from '@/tools/du/du-options.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Resolves du input flags into defaulted options. */
export class DuOptionResolver {
  /** Applies defaults to du input flags. */
  public resolve(input: Ro<DuInput>): DuOptions {
    return {
      all: input.all ?? false,
      follow: input.follow ?? false,
      human: input.human ?? false,
      ...typeof input.maxDepth === 'undefined' ? {} : { maxDepth: input.maxDepth },
      oneFileSystem: input.oneFileSystem ?? false,
      summarize: input.summarize ?? false,
      total: input.total ?? false,
    };
  }
}
