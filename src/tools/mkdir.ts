import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { ONE, ZERO } from '../core/numbers.js';
import { createDirectories } from './mkdir-ops.js';
import { decodeSchema } from '../core/json-schema.js';
import { directoryPaths } from '../core/aliases.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import { OCTAL_777 } from '../core/numbers-base.js';
import { parseMode } from '../core/mode.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type Input = InputSchemaInput;
type InputSchemaSpec = `
mode:s?
parents:b?
path:s?
paths:s[]?
verbose:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"mode":{"description":"Permission mode, like \
\`755\` or \`u=rwx,go=rx\`.","type":"string"},"parents":{"description":"Create missing parents like \
\`mkdir -p\`. Default: false.","type":"boolean"},"path":{"description":"Directory path, relative to the \
project or absolute.","minLength":1,"type":"string"},"paths":{"minItems":1,"description":"Alias for one \
or more \`path\` values; do not combine with \`path\`.","type":"array","items":{"minLength":1,\
"type":"string"}},"verbose":{"description":"Report the created directory like \`mkdir -v\`.",\
"type":"boolean"}}}
`);
const MKDIR_META: string = `
{"description":"Create a directory with Linux \`mkdir\` semantics (\`-p\`, \`-m\`, \`-v\`). Targets \
outside the project, including through symlinks, require external_directory approval.","mutates":true,\
"name":"mkdir","pipeable":false}
`;
export const mkdirTool: ToolSpec<Input> = toolSpec<Input>(MKDIR_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
    const directories: string[] = directoryPaths(input);
    const mode: number | undefined
      = typeof input.mode === 'undefined'
        ? NO_VALUE
        : parseMode(
          input.mode,
          OCTAL_777,
          true,
        );
    const { created, summaries }: { readonly created: boolean; readonly summaries: string[] }
      = await createDirectories(
        ctx,
        directories,
        mk(input, /m127/u),
        mode,
      );
    return textResult(summaries.join(''), {
      created,
      ...directories.length === ONE ? { path: directories[ZERO] } : {},
      mode: mode ?? null,
      paths: directories,
    });
  },
]);
