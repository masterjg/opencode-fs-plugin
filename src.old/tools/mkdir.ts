import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  schemaArray,
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { createDirectories } from './mkdir-ops.js';
import { directoryPaths } from '../core/aliases.js';
import { mutatingTool } from '../core/tool-spec.js';
import { NO_VALUE } from '../core/absent.js';
import { OCTAL_777 } from '../core/numbers-base.js';
import { parseMode } from '../core/mode.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    mode: schemaOptional(schemaString({ description: 'Permission mode, like `755` or `u=rwx,go=rx`.' })),
    parents: schemaOptional(
      schemaBoolean({ description: 'Create missing parents like `mkdir -p`. Default: false.' }),
    ),
    path: schemaOptional(
      schemaString({ description: 'Directory path, relative to the project or absolute.', minLength: ONE }),
    ),
    paths: schemaOptional(
      schemaArray(
        schemaString({ minLength: ONE }),
        { description: 'Alias for one or more `path` values; do not combine with `path`.', minItems: ONE },
      ),
    ),
    verbose: schemaOptional(schemaBoolean({ description: 'Report the created directory like `mkdir -v`.' })),
  },
  { additionalProperties: false },
);
export const mkdirTool: ToolSpec<Input> = mutatingTool<Input>(
  'mkdir',
  'Create a directory with Linux `mkdir` semantics (`-p`, `-m`, `-v`). Targets outside the project, '
  + 'including through symlinks, require external_directory approval.',
  [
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
          input,
          mode,
        );
      return textResult(summaries.join(''), {
        created,
        ...directories.length === ONE ? { path: directories[ZERO] } : {},
        mode: mode ?? null,
        paths: directories,
      });
    },
  ],
);
