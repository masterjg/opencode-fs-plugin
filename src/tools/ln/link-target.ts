import type { PermissionEntry } from '@/core/permissions/permission-entry.js';

/** Resolved link creation source text and its permission entries. */
export interface LinkSource {
  readonly entries: readonly PermissionEntry[];
  readonly text: string;
}
