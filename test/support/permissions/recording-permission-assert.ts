import type { Assert as PermissionAssert } from '@/core/permissions/assert.js';
import type { AssertInput as PermissionAssertInput } from '@/core/permissions/assert-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Permission assert double recording host permission requests. */
export class RecordingPermissionAssert implements PermissionAssert {
  public readonly requests: PermissionAssertInput[] = [];

  public async assert(request: Ro<PermissionAssertInput>): Promise<void> {
    await Promise.resolve();
    this.requests.push({
      ...request,
      resources: [...request.resources],
      save: [...request.save],
      source: { ...request.source },
    });
  }
}
