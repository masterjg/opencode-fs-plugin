import type { Input as DuInput } from '@/tools/filesystem/inspect/du/input.js';
import type { Options as DuOptions } from '@/tools/filesystem/inspect/du/options.js';
import type { Ro } from '@/core/readonly/ro.js';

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

/**
 * Resolves du input flags into defaulted options.
 */
export class OptionResolver {
  private readonly defaults: DuDefaults = DEFAULTS;

  /**
   * Resolves one optional boolean flag.
   *
   * @param value The value input.
   * @param fallback The fallback input.
   * @returns The resulting value.
   */
  private static flag(value: boolean | undefined, fallback: boolean): boolean {
    return value ?? fallback;
  }

  /**
   * Builds the optional maxDepth property.
   *
   * @param maxDepth The max depth input.
   * @returns The resulting value.
   */
  private static maxDepthOption(maxDepth: number | undefined): { readonly maxDepth?: number } {
    return typeof maxDepth === 'undefined' ? {} : { maxDepth };
  }

  /**
   * Applies defaults to du input flags.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  public resolve(input: Ro<DuInput>): DuOptions {
    return {
      all: OptionResolver.flag(input.all, this.defaults.all),
      follow: OptionResolver.flag(input.follow, this.defaults.follow),
      human: OptionResolver.flag(input.human, this.defaults.human),
      ...OptionResolver.maxDepthOption(input.maxDepth),
      oneFileSystem: OptionResolver.flag(input.oneFileSystem, this.defaults.oneFileSystem),
      summarize: OptionResolver.flag(input.summarize, this.defaults.summarize),
      total: OptionResolver.flag(input.total, this.defaults.total),
    };
  }
}
