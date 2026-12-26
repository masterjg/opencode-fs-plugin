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
import { ONE, ZERO } from '../core/numbers.js';
import {
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { SOURCE_ALIAS_FIELD, SOURCES_FIELD } from '../core/schema-fields.js';
import { FsError } from '../core/errors.js';
import { mutatingTool } from '../core/tool-spec.js';
import type { Ro } from '../core/readonly.js';
import { runMoves } from './mv-copy.js';
import { sourcesFrom } from '../core/aliases.js';
import type { Static } from '@sinclair/typebox';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    destination: schemaString({ minLength: ONE }),
    force: schemaOptional(schemaBoolean({ description: 'Overwrite existing destinations (`-f`).' })),
    noClobber: schemaOptional(schemaBoolean({ description: 'Never overwrite (`-n`).' })),
    source: SOURCE_ALIAS_FIELD,
    sources: SOURCES_FIELD,
    update: schemaOptional(schemaBoolean({ description: 'Move only when the source is newer (`-u`).' })),
    verbose: schemaOptional(schemaBoolean({ description: 'Report moved paths (`-v`).' })),
  },
  { additionalProperties: false },
);
export const mvTool: ToolSpec<Input> = mutatingTool<Input>(
  'mv',
  'Move or rename files and directories with Linux `mv` semantics (`-f`, `-n`, `-u`, `-v`). '
  + 'Cross-device moves fall back to copy-then-remove.',
  [
    inputSchema,
    async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
      const requestedSources: readonly string[] = sourcesFrom(input);
      if (requestedSources.length === ZERO) {
        throw new FsError('mv needs sources: [...]', 'invalid');
      }
      const sources: SourceEntry[] = await collectSources(ctx, requestedSources);
      const jobs: Job[] = await planJobs(
        ctx,
        sources,
        input.destination,
      );
      const moved: string[] = await runMoves(
        ctx,
        jobs,
        input,
      );
      return textResult(verboseOutput(
        jobs,
        moved,
        input.verbose ?? false,
      ), { moved: moved.length });
    },
  ],
);
