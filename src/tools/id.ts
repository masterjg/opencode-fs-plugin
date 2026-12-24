import * as os from 'node:os';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import {
  FOUR,
  THREE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import { lookupGroup, lookupUser } from '../core/fsutil.js';
import { decodeSchema } from '../core/json-schema.js';
import { fs } from '../core/runtime.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type Input = InputSchemaInput;
type InputSchemaSpec = `
only:l(user|group|groups)?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"only":{"description":"Print only uid, gid, \
or group list (\`-u\`, \`-g\`, \`-G\`).","anyOf":[{"const":"user","type":"string"},{"const":"group",\
"type":"string"},{"const":"groups","type":"string"}]}}}
`);
type IdClass = 'user' | 'group' | 'groups';
type IdState = { gid: number; groups: { gid: number; name: string }[] }
  & { uid: number; user: string };
const onlyResult = (
  only: IdClass,
  uid: number,
  gid: number,
  groups: Ro<{ gid: number; name: string }[]>,
): ToolResult => {
  if (only === 'user') {
    return textResult(`${String(uid)}\n`, { uid });
  }
  if (only === 'group') {
    return textResult(`${String(gid)}\n`, { gid });
  }
  return textResult(
    `${groups.map((entry: Ro<{ gid: number; name: string }>): number => entry.gid).join(' ')}\n`,
    { groups },
  );
};
const fullResult = async (state: Ro<IdState>): ToolPromise => {
  const group: string = await lookupGroup(state.gid);
  const members: string = state.groups
    .map((entry: Ro<{ gid: number; name: string }>): string => `${String(entry.gid)}(${entry.name})`)
    .join(',');
  return textResult(`uid=${String(state.uid)}(${state.user}) gid=${String(state.gid)}(${group}) groups=${members}\n`, {
    ...{ gid: state.gid, groups: state.groups },
    ...{ uid: state.uid },
  });
};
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
      (left: Ro<[number, string]>, right: Ro<[number, string]>): number => left[ZERO] - right[ZERO],
    )
    .map(([gid, name]: Ro<[number, string]>): { gid: number; name: string } => ({ gid, name }));
};
const ID_META: string = `
{"description":"Print the current uid, gid, and group memberships with names (\`-u\`, \`-g\`, \`-G\`).",\
"mutates":false,"name":"id","pipeable":false}
`;
export const idTool: ToolSpec<Input> = toolSpec<Input>(ID_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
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
    return await fullResult({ ...{ gid, groups }, ...{ uid, user } });
  },
]);
