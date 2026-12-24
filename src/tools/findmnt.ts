import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import {
  FIVE,
  FOUR,
  ONE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import { decodeSchema } from '../core/json-schema.js';
import { fs } from '../core/runtime.js';
import { fsFailure } from './df.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type Input = InputSchemaInput;
type InputSchemaSpec = `
fsType:s?
noHeader:b?
paths:s[]?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"fsType":{"description":"Only this filesystem \
type.","type":"string"},"noHeader":{"description":"Omit the header row.","type":"boolean"},\
"paths":{"description":"Only mounts containing these paths.","type":"array","items":{"minLength":1,\
"type":"string"}}}}
`);
type Mount = { fsType: string; options: string }
  & { source: string; target: string };
const mountInfoText = async (): Promise<string> => await fs.readFile('/proc/self/mountinfo', 'utf8').catch(fsFailure);
export const parseMount = (line: string): Mount => {
  const fields: string[] = line.split(' ');
  const separator: number = fields.indexOf('-');
  const decode = (value: string): string => value.replaceAll(
    /\\(?<octal>[0-7]{3})/gu,
    (...args: Ro<[string, string]>): string => String.fromCharCode(Number.parseInt(args[ONE], 8)),
  );
  return {
    ...{ fsType: String(fields[separator + ONE]), options: String(fields[FIVE]) },
    ...{ source: decode(String(fields[separator + TWO])), target: decode(String(fields[FOUR])) },
  };
};
const FINDMNT_META: string = `
{"description":"List mounted filesystems from /proc/self/mountinfo with target, source, type, and options \
(\`-T\`, \`-t\`, \`-n\`).","mutates":false,"name":"findmnt","pipeable":false}
`;
export const findmntTool: ToolSpec<Input> = toolSpec<Input>(FINDMNT_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
    await ctx.permission.assertTrusted(['*']);
    const text: string = await mountInfoText();
    const mounts: Mount[] = text.split('\n').filter(Boolean)
      .map(parseMount);
    const filters: string[] = (input.paths ?? []).map((value: string): string => {
      const normalized: string = value.replace(/\/+$/u, '');
      return normalized.length > ZERO ? normalized : '/';
    });
    const rows: string[] = mounts
      .filter(
        (mount: Ro<Mount>): boolean => typeof input.fsType === 'undefined' || mount.fsType === input.fsType,
      )
      .filter(
        (mount: Ro<Mount>): boolean => filters.length === ZERO
          || filters.some(
            (path: string): boolean => mount.target === path
              || mount.target === '/'
              || path.startsWith(`${mount.target}/`)
              || mount.target.startsWith(`${path}/`),
          ),
      )
      .map((mount: Ro<Mount>): string => `${mount.target} ${mount.source} ${mount.fsType} ${mount.options}`);
    const header: string = 'TARGET SOURCE FSTYPE OPTIONS';
    const lines: string[] = input.noHeader ?? false ? rows : [header, ...rows];
    return textResult(lines.length > ZERO ? `${lines.join('\n')}\n` : '', { mounts: rows.length });
  },
]);
