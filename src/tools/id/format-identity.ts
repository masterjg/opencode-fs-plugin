import type { IdentityFormatter } from './identity-formatter.js';
import type { IdentityGroup } from './identity-group.js';
import type { IdentityState } from './identity-state.js';
import type { IdInput } from './id-input.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const GROUP_ONLY = 'group';
const NEWLINE = '\n';
const USER_ONLY = 'user';

/** Formats identity states into GNU `id`-compatible output. */
export class IdentityTextFormatter implements IdentityFormatter {
  private readonly groupOnly: string = GROUP_ONLY;

  private readonly newline: string = NEWLINE;

  private readonly userOnly: string = USER_ONLY;

  public full(state: Ro<IdentityState>): string {
    const members: string = state.groups
      .map((entry: Ro<IdentityGroup>): string => `${String(entry.gid)}(${entry.name})`)
      .join(',');
    return `uid=${String(state.uid)}(${state.user}) gid=${String(state.gid)}(${state.group}) `
      + `groups=${members}${this.newline}`;
  }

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
