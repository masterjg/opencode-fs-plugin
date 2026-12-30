import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Input as GrepInput } from '@/tools/search/grep/input.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Resolves grep path inputs and filename output policy.
 */
export class InputPolicy {
  private readonly aliases: AliasInputResolver = new AliasInputResolver();

  private readonly singleTargetCount: number = CollectionSizes.single;

  /**
   * Resolves requested paths with an empty fallback.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  public paths(input: Ro<GrepInput>): readonly string[] {
    return this.aliases.pathsFrom(input) ?? [];
  }

  /**
   * Decides whether output prefixes rows with the target filename.
   *
   * @param input The input argument.
   * @param targetCount Count of collected targets being searched.
   * @returns The resulting value.
   */
  public showName(input: Ro<GrepInput>, targetCount: number): boolean {
    if (input.noFilename ?? false) {
      return false;
    }
    return (input.withFilename ?? false)
      || targetCount > this.singleTargetCount
      || (input.recursive ?? false);
  }
}
