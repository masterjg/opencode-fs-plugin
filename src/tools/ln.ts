import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { ONE, ZERO } from '../core/numbers.js';
import { createLinks } from './ln-ops.js';
import { decodeSchema } from '../core/json-schema.js';
import { FsError } from '../core/errors.js';
import { isDirectory } from './ln-target.js';
import { mk } from '../core/marker.js';
import { reportText } from './rm-shared.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { sourcesFrom } from '../core/aliases.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type Input = InputSchemaInput;
type InputSchemaSpec = `
destination:s
force:b?
noDereference:b?
relative:b?
source:s?
sources:s[]?
symbolic:b?
verbose:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","required":["destination"],\
"properties":{"destination":{"description":"Link path, or an existing directory for multiple sources.",\
"minLength":1,"type":"string"},"force":{"description":"Replace existing destinations (\`-f\`).",\
"type":"boolean"},"noDereference":{"description":"Hard-link a symlink itself (\`-P\`).","type":"boolean"},\
"relative":{"description":"Create relative symbolic links (\`-r\`).","type":"boolean"},\
"source":{"description":"Alias for a single element of \`sources\`.","minLength":1,"type":"string"},\
"sources":{"minItems":1,"type":"array","items":{"minLength":1,"type":"string"}},\
"symbolic":{"description":"Create symbolic links (\`-s\`).","type":"boolean"},\
"verbose":{"description":"Report created links (\`-v\`).","type":"boolean"}}}
`);
const LN_META: string = `
{"description":"Create hard or symbolic links with Linux \`ln\` semantics (\`-s\`, \`-f\`, \`-P\`, \`-r\`,\
 \`-v\`). Symbolic targets may be dangling; hard-link sources must exist.","mutates":true,"name":"ln",\
"pipeable":false}
`;
export const lnTool: ToolSpec<Input> = toolSpec<Input>(LN_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
    const sourcePaths: string[] = sourcesFrom(input);
    if (sourcePaths.length === ZERO) {
      throw mk(new FsError('ln needs sources: [...]', 'invalid'), /mrg/u);
    }
    const destTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(input.destination);
    const destIsDirectory: boolean = await isDirectory(destTarget.full);
    if (sourcePaths.length > ONE && !destIsDirectory) {
      throw new FsError('Multiple sources require an existing directory destination.', 'not-directory');
    }
    const joinInto: boolean = destIsDirectory || sourcePaths.length > ONE;
    const created: string[] = await createLinks(
      ctx,
      sourcePaths,
      destTarget.full,
      joinInto,
      input,
    );
    return textResult(
      reportText(
        created.map((item: string): string => `'${item}' created`),
        input.verbose,
      ),
      { created },
    );
  },
]);
