
import type { Group as IdentityGroup } from '@/tools/system/id/identity/group.js';
import type { State as IdentityState } from '@/tools/system/id/identity/state.js';
import type { Input as IdInput } from '@/tools/system/id/input.js';
import type { Ro } from '@/core/readonly/ro.js';

const GROUP_ONLY = 'group';

const NEWLINE = '\n';

const USER_ONLY = 'user';

/**
 * Formats identity states into GNU `id`-compatible output.
 */
export class TextFormatter {
  private readonly groupOnly: string = GROUP_ONLY;

  private readonly newline: string = NEWLINE;

  private readonly userOnly: string = USER_ONLY;

  /**
   * Handles the full operation.
   *
   * @param state The state input.
   * @returns The resulting value.
   */
  public full(state: Ro<IdentityState>): string {
    const members: string = state.groups
      .map((entry: Ro<IdentityGroup>): string => `${String(entry.gid)}(${entry.name})`)
      .join(',');
    return `uid=${String(state.uid)}(${state.user}) gid=${String(state.gid)}(${state.group}) `
      + `groups=${members}${this.newline}`;
  }

  /**
   * Handles the only operation.
   *
   * @param only The only input.
   * @param state The state input.
   * @returns The resulting value.
   */
  public only(only: NonNullable<IdInput['only']>, state: Ro<IdentityState>): string {
    if (only === this.userOnly) {
      return `${String(state.uid)}${this.newline}`;
    }
    if (only === this.groupOnly) {
      return `${String(state.gid)}${this.newline}`;
    }
    return `${state.groups.map((entry: Ro<IdentityGroup>): number => entry.gid).join(' ')}${this.newline}`;
  }
}
