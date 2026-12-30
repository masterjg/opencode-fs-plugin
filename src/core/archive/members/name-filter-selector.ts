
import { NO_VALUE } from '@/core/no-value.js';

/**
 * Filters archive members by an optional requested name list.
 */
export class NameFilterSelector {
  private readonly absent: undefined = NO_VALUE;

  /**
   * Selects the configured value.
   *
   * @param all The all input.
   * @param members The members input.
   * @returns The resulting value.
   */
  public select<T extends { readonly name: string }>(
    all: readonly T[],
    members: readonly string[] | undefined,
  ): T[] {
    if (members === this.absent) {
      return [...all];
    }
    const wanted: Set<string> = new Set<string>(members);
    return all.filter((entry: T): boolean => wanted.has(entry.name));
  }
}
