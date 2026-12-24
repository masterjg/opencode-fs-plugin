import {
  collectSources,
  type Job,
  planJobs,
  type SourceEntry,
  verboseOutput,
} from './mv-plan.js';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
import { runMoves } from './mv-copy.js';
import type { SchemaInput } from '../core/schema-input.js';
import { sourcesFrom } from '../core/aliases.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { ZERO } from '../core/numbers.js';
type Input = InputSchemaInput;
type InputSchemaSpec = `
destination:s
source:s?
sources:s[]?
force:b?
noClobber:b?
update:b?
verbose:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","required":["destination"],\
"properties":{"destination":{"minLength":1,"type":"string"},"source":{"description":"Alias for a single \
element of \`sources\`.","minLength":1,"type":"string"},"sources":{"minItems":1,"type":"array",\
"items":{"minLength":1,"type":"string"}},"force":{"description":"Overwrite existing destinations \
(\`-f\`).","type":"boolean"},"noClobber":{"description":"Never overwrite (\`-n\`).","type":"boolean"},\
"update":{"description":"Move only when the source is newer (\`-u\`).","type":"boolean"},\
"verbose":{"description":"Report moved paths (\`-v\`).","type":"boolean"}}}
`);
const MV_META: string = `
{"description":"Move or rename files and directories with Linux \`mv\` semantics (\`-f\`, \`-n\`, \`-u\`, \
\`-v\`). Cross-device moves fall back to copy-then-remove.","mutates":true,"name":"mv","pipeable":false}
`;
export const mvTool: ToolSpec<Input> = toolSpec<Input>(MV_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
    const requestedSources: readonly string[] = sourcesFrom(input);
    if (requestedSources.length === ZERO) {
      throw mk(new FsError('mv needs sources: [...]', 'invalid'), /mro/u);
    }
    const sources: SourceEntry[] = await collectSources(ctx, requestedSources);
    const jobs: Job[] = await planJobs(
      ctx,
      sources,
      input.destination,
    );
    const moved: string[] = await runMoves(
      mk(ctx, /mf/u),
      jobs,
      input,
    );
    return textResult(verboseOutput(
      jobs,
      moved,
      input.verbose ?? false,
    ), { moved: moved.length });
  },
]);
