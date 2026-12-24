import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import {
  type Mode,
  resolveLink,
  resolveRequested,
} from './readlink-resolve.js';
import { decodeSchema } from '../core/json-schema.js';
import { eachSequential } from '../core/sequential.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
mode:l(raw|canonical|existing|missing)?
noNewline:b?
paths:s[]
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","required":["paths"],\
"properties":{"mode":{"description":"raw, canonical (-f), existing (-e), or missing (-m). Default: raw.",\
"anyOf":[{"const":"raw","type":"string"},{"const":"canonical","type":"string"},{"const":"existing",\
"type":"string"},{"const":"missing","type":"string"}]},"noNewline":{"description":"Do not append a \
newline (\`-n\`).","type":"boolean"},"paths":{"minItems":1,"type":"array","items":{"minLength":1,\
"type":"string"}}}}
`);
const DEFAULT_MODE = 'raw';
type Input = InputSchemaInput;
const READLINK_META: string = `
{"description":"Print symbolic-link targets or canonical paths with Linux \`readlink\` semantics (\`-f\`, \
\`-e\`, \`-m\`, \`-n\`).","mutates":false,"name":"readlink","pipeable":false}
`;
export const readlinkTool: ToolSpec<Input> = toolSpec<Input>(READLINK_META, [
  inputSchema,
  async function runTool(ctx: Ctx, input: Ro<Input>): ToolPromise {
    const mode: Mode = input.mode ?? DEFAULT_MODE;
    const results: string[] = [];
    await eachSequential(input.paths, async (requested): Promise<void> => {
      const target: ResolvedTarget = await resolveRequested(ctx, { mode, requested });
      await ctx.permission.assert([{ boundary: target.full, target }]);
      results.push(await resolveLink({ ...{ ctx, full: target.full }, ...{ mode, requested } }));
    });
    const text: string = results.join(input.noNewline ?? false ? '' : '\n');
    return textResult(input.noNewline ?? false ? text : `${text}\n`, { mode, paths: input.paths });
  },
]);
