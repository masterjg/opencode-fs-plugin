import type { PermissionAssert } from '@/core/permissions/permission-assert.js';
import type { PermissionAssertInput } from '@/core/permissions/permission-assert-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Permission assert double recording host permission requests. */
export class RecordingPermissionAssert implements PermissionAssert {
  public readonly requests: PermissionAssertInput[] = [];

  public async assert(request: Ro<PermissionAssertInput>): Promise<void> {
    await Promise.resolve();
    this.requests.push({
      action: request.action,
      agent: request.agent,
      resources: [...request.resources],
      save: [...request.save],
      sessionID: request.sessionID,
      source: { ...request.source },
    });
  }
}
