import { type CommRows, mergeRows } from './comm-columns.js';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import { resolveFollowedPath } from './cp.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { splitLines } from '../core/format.js';
import { syscall } from '../core/fsutil.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { ZERO } from '../core/numbers.js';
type Input = InputSchemaInput;
type InputSchemaSpec = `
left:s
outputDelimiter:s?
right:s
suppress1:b?
suppress2:b?
suppress3:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","required":["left","right"],\
"properties":{"left":{"description":"First sorted file.","minLength":1,"type":"string"},\
"outputDelimiter":{"description":"Column separator. Default: tab.","type":"string"},\
"right":{"description":"Second sorted file.","minLength":1,"type":"string"},\
"suppress1":{"description":"Suppress column 1 (\`-1\`).","type":"boolean"},\
"suppress2":{"description":"Suppress column 2 (\`-2\`).","type":"boolean"},\
"suppress3":{"description":"Suppress column 3 (\`-3\`).","type":"boolean"}}}
`);
const readRows = async (ctx: Ctx, left: string, right: string): Promise<CommRows> => {
  const leftFull: string = await resolveFollowedPath(
    ctx,
    left,
    false,
  );
  const rightFull: string = await resolveFollowedPath(
    ctx,
    right,
    false,
  );
  const [leftRows, rightRows]: [string[], string[]] = await syscall(
    async (): Promise<[string[], string[]]> => await Promise.all([
      fs.readFile(leftFull, 'utf8').then((text: string): string[] => splitLines(text)),
      fs.readFile(rightFull, 'utf8').then((text: string): string[] => splitLines(text)),
    ]),
  );
  return { left: leftRows, right: rightRows };
};
const COMM_META: string = `
{"description":"Compare two sorted files column by column (\`-1\`, \`-2\`, \`-3\`, \
\`--output-delimiter\`).","mutates":false,"name":"comm","pipeable":false}
`;
export const commTool: ToolSpec<Input> = toolSpec<Input>(COMM_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
    const rows: CommRows = await readRows(
      mk(ctx, /mlh/u),
      input.left,
      mk(input.right, /mp7/u),
    );
    const output: string[] = mergeRows(rows, input);
    return textResult(output.length > ZERO ? `${output.join('\n')}\n` : '', { lines: output.length });
  },
]);
