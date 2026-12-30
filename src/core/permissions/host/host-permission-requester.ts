import * as path from 'node:path';
import type { AssertInput as PermissionAssertInput } from '@/core/permissions/assert-input.js';
import type { Context as PermissionContext } from '@/core/permissions/context.js';
import type { Services as PermissionGateServices } from '@/core/permissions/gate/services.js';
import type { Ro } from '@/core/readonly/ro.js';

interface PermissionCaller {
  readonly agent: string;
  readonly sessionID: string;
  readonly source: {
    readonly id: string;
    readonly messageID: string;
    readonly type: 'tool';
  };
}

/**
 * Builds and submits permission assertions to the OpenCode host.
 */
export class HostPermissionRequester {
  private readonly context: Ro<PermissionContext>;

  private readonly services: Ro<PermissionGateServices>;

  /**
   * Creates the host permission requester instance.
   *
   * @param context The context input.
   * @param services The services input.
   */
  public constructor(context: Ro<PermissionContext>, services: Ro<PermissionGateServices>) {
    this.context = context;
    this.services = services;
  }

  /**
   * Handles the slash operation.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  public static slash(value: string): string {
    return value.split(path.sep).join('/');
  }

  /**
   * Handles the request operation.
   *
   * @param action The action input.
   * @param resources The resources input.
   * @param save The save input.
   */
  public async request(
    action: string,
    resources: readonly string[],
    save: readonly string[],
  ): Promise<void> {
    const caller: PermissionCaller = this.base();
    const input: PermissionAssertInput = {
      action,
      agent: caller.agent,
      resources,
      save,
      sessionID: caller.sessionID,
      source: caller.source,
    };
    await this.services.assertPermission.assert(input);
  }

  /**
   * Handles the base operation.
   *
   * @returns The resulting value.
   */
  private base(): PermissionCaller {
    return {
      agent: this.context.agent,
      sessionID: this.context.sessionID,
      source: {
        id: this.context.id,
        messageID: this.context.messageID,
        type: 'tool',
      },
    };
  }
}
