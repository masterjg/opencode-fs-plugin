import type { NamedMemberSelecting } from './named-member-selecting.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';

/** Filters archive members by an optional requested name list. */
export class NameFilterSelector implements NamedMemberSelecting {
  private readonly absent: undefined = NO_VALUE;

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
