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
import {
  schemaBoolean,
  schemaLiteral,
  schemaObject,
  schemaOptional,
  schemaUnion,
} from '../core/schema-builder.js';
import { eachSequential } from '../core/sequential.js';
import { readOnlyTool } from '../core/tool-spec.js';
import { REQUIRED_PATHS_FIELD } from '../core/schema-fields.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    mode: schemaOptional(
      schemaUnion(
        [
          schemaLiteral('raw'),
          schemaLiteral('canonical'),
          schemaLiteral('existing'),
          schemaLiteral('missing'),
        ],
        { description: 'raw, canonical (-f), existing (-e), or missing (-m). Default: raw.' },
      ),
    ),
    noNewline: schemaOptional(schemaBoolean({ description: 'Do not append a newline (`-n`).' })),
    paths: REQUIRED_PATHS_FIELD,
  },
  { additionalProperties: false },
);
const DEFAULT_MODE = 'raw';

export const readlinkTool: ToolSpec<Input> = readOnlyTool<Input>(
  'readlink',
  'Print symbolic-link targets or canonical paths with Linux `readlink` semantics (`-f`, `-e`, `-m`, '
  + '`-n`).',
  [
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
  ],
);
