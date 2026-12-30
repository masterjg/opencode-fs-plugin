import type { InfoSnapshot as PermissionInfoSnapshot } from '@/core/permissions/info-snapshot.js';

/**
 * Host lookup source for a session's effective permissions.
 */
export interface SessionInfoSource {
  readonly get: (
    input: Readonly<{ readonly sessionID: string }>,
  ) => Promise<PermissionInfoSnapshot | null | undefined>;
}
