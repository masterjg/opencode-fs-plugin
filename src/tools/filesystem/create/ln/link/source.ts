import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';

/**
 * Resolved link creation source text and its permission entries.
 */
export interface Source {
  readonly entries: readonly PermissionEntry[];
  readonly text: string;
}
