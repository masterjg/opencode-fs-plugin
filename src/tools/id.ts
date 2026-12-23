import * as os from 'node:os';
import { closedObject, readTool } from './cp.js';
import {
  FOUR,
  THREE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import { lookupGroup, lookupUser } from '../core/fsutil.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TLiteral,
  TObject,
  TOptional,
  TUnion,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { fs } from '../core/runtime.js';
import { literalOf } from './df.js';
import { typebox } from '../core/typebox.js';
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{ only: TOptional<TUnion<[
  TLiteral<'user'>,
  TLiteral<'group'>,
  TLiteral<'groups'>,
]>>; }>
  = closedObject({
    only: typebox.optional(
      typebox.union([
        literalOf('user'),
        literalOf('group'),
        literalOf('groups'),
      ], {
        description: 'Print only uid, gid, or group list (`-u`, `-g`, `-G`).',
      }),
    ),
  });

/** Identity class selected by the `only` switch. */
type IdClass = 'user' | 'group' | 'groups';
interface IdState {
  gid: number;
  groups: { gid: number; name: string }[];
  uid: number;
  user: string;
}

/**
 * Prints only the requested id class.
 *
 * @param only - Requested class.
 * @param uid - User id.
 * @param gid - Group id.
 * @param groups - Group memberships.
 * @returns Command result.
 */
const onlyResult = (
  only: IdClass,
  uid: number,
  gid: number,
  groups: DeepReadonly<{ gid: number; name: string }[]>,
): ToolResult => {
  if (only === 'user') {
    return textResult(`${String(uid)}\n`, { uid });
  }
  if (only === 'group') {
    return textResult(`${String(gid)}\n`, { gid });
  }
  return textResult(
    `${groups.map((entry: DeepReadonly<{ gid: number; name: string }>): number => entry.gid).join(' ')}\n`,
    { groups },
  );
};

/**
 * Prints the full uid, gid and group line.
 *
 * @param state - Resolved identity.
 * @returns Command result.
 */
const fullResult = async (state: DeepReadonly<IdState>): Promise<ToolResult> => {
  const group: string = await lookupGroup(state.gid);
  const members: string = state.groups
    .map((entry: DeepReadonly<{ gid: number; name: string }>): string => `${String(entry.gid)}(${entry.name})`)
    .join(',');
  return textResult(`uid=${String(state.uid)}(${state.user}) gid=${String(state.gid)}(${group}) groups=${members}\n`, {
    gid: state.gid,
    groups: state.groups,
    uid: state.uid,
  });
};

/**
 * Collects the group memberships of one user.
 *
 * @param user - User name.
 * @param primary - Primary group id.
 * @returns Group ids and names sorted by id.
 */
const groupsFor = async (user: string, primary: number): Promise<{ gid: number; name: string }[]> => {
  const entries: Map<number, string> = new Map<number, string>();
  const text: string = await fs.readFile('/etc/group', 'utf8').catch((): string => '');
  const rows: string[][] = text.split('\n').map((line: string): string[] => line.split(':'));
  for (const fields of rows) {
    if (fields.length < FOUR) {
      continue;
    }
    const gid: number = Number(fields[TWO]);
    if (gid === primary || String(fields[THREE]).split(',')
      .includes(user)) {
      entries.set(gid, String(fields[ZERO]));
    }
  }
  if (!entries.has(primary)) {
    entries.set(primary, await lookupGroup(primary));
  }
  return [...entries.entries()]
    .sort(
      (left: DeepReadonly<[number, string]>, right: DeepReadonly<[number, string]>): number => left[ZERO] - right[ZERO],
    )
    .map(([gid, name]: DeepReadonly<[number, string]>): { gid: number; name: string } => ({ gid, name }));
};
export const idTool: ToolSpec<Input> = readTool<Input>(
  'id',
  'Print the current uid, gid, and group memberships with names (`-u`, `-g`, `-G`).',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
    await ctx.permission.assertTrusted(['*']);
    const uid: number = process.getuid?.() ?? os.userInfo().uid;
    const gid: number = process.getgid?.() ?? os.userInfo().gid;
    const user: string = await lookupUser(uid);
    const groups: { gid: number; name: string }[] = await groupsFor(user, gid);
    if (typeof input.only !== 'undefined') {
      return onlyResult(
        input.only,
        uid,
        gid,
        groups,
      );
    }
    return await fullResult({
      gid,
      groups,
      uid,
      user,
    });
  },
);
