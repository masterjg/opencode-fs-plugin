import type { DuInput } from '@/tools/filesystem/inspect/du/input.js';
import type { DuOptions } from '@/tools/filesystem/inspect/du/options.js';
import type { Ro } from '@/core/support/readonly/ro.js';

interface DuDefaults {
  readonly all: boolean;
  readonly follow: boolean;
  readonly human: boolean;
  readonly oneFileSystem: boolean;
  readonly summarize: boolean;
  readonly total: boolean;
}

const DEFAULTS: DuDefaults = {
  all: false,
  follow: false,
  human: false,
  oneFileSystem: false,
  summarize: false,
  total: false,
};

/** Resolves du input flags into defaulted options. */
export class DuOptionResolver {
  private readonly defaults: DuDefaults = DEFAULTS;

  /** Resolves one optional boolean flag. */
  private static flag(value: boolean | undefined, fallback: boolean): boolean {
    return value ?? fallback;
  }

  /** Builds the optional maxDepth property. */
  private static maxDepthOption(maxDepth: number | undefined): { readonly maxDepth?: number } {
    return typeof maxDepth === 'undefined' ? {} : { maxDepth };
  }

  /** Applies defaults to du input flags. */
  public resolve(input: Ro<DuInput>): DuOptions {
    return {
      all: DuOptionResolver.flag(input.all, this.defaults.all),
      follow: DuOptionResolver.flag(input.follow, this.defaults.follow),
      human: DuOptionResolver.flag(input.human, this.defaults.human),
      ...DuOptionResolver.maxDepthOption(input.maxDepth),
      oneFileSystem: DuOptionResolver.flag(input.oneFileSystem, this.defaults.oneFileSystem),
      summarize: DuOptionResolver.flag(input.summarize, this.defaults.summarize),
      total: DuOptionResolver.flag(input.total, this.defaults.total),
    };
  }
}
