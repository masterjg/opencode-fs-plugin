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
import { createLinks } from './ln-ops.js';
import { FsError } from '../core/errors.js';
import { isDirectory } from './ln-target.js';
import { mutatingTool } from '../core/tool-spec.js';
import { reportText } from './rm-shared.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { sourcesFrom } from '../core/aliases.js';
import type { Static } from '@sinclair/typebox';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    destination: schemaString(
      { description: 'Link path, or an existing directory for multiple sources.', minLength: ONE },
    ),
    force: schemaOptional(schemaBoolean({ description: 'Replace existing destinations (`-f`).' })),
    noDereference: schemaOptional(schemaBoolean({ description: 'Hard-link a symlink itself (`-P`).' })),
    relative: schemaOptional(schemaBoolean({ description: 'Create relative symbolic links (`-r`).' })),
    source: SOURCE_ALIAS_FIELD,
    sources: SOURCES_FIELD,
    symbolic: schemaOptional(schemaBoolean({ description: 'Create symbolic links (`-s`).' })),
    verbose: schemaOptional(schemaBoolean({ description: 'Report created links (`-v`).' })),
  },
  { additionalProperties: false },
);
export const lnTool: ToolSpec<Input> = mutatingTool<Input>(
  'ln',
  'Create hard or symbolic links with Linux `ln` semantics (`-s`, `-f`, `-P`, `-r`, `-v`). Symbolic '
  + 'targets may be dangling; hard-link sources must exist.',
  [
    inputSchema,
    async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
      const sourcePaths: string[] = sourcesFrom(input);
      if (sourcePaths.length === ZERO) {
        throw new FsError('ln needs sources: [...]', 'invalid');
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
  ],
);
