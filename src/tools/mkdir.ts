import {
  closedObject,
  flagField,
  mutationTool,
} from './cp.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TArray,
  TBoolean,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import { createDirectories } from './mkdir-ops.js';
import type { DeepReadonly } from '../core/readonly.js';
import { directoryPaths } from '../core/aliases.js';
import { NO_VALUE } from '../core/absent.js';
import { OCTAL_777 } from '../core/numbers-base.js';
import { parseMode } from '../core/mode.js';
import { pathList } from './rm-shared.js';
import { typebox } from '../core/typebox.js';
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{
  mode: TOptional<TString>;
  parents: TOptional<TBoolean>;
  path: TOptional<TString>;
  paths: TOptional<TArray<TString>>;
  verbose: TOptional<TBoolean>;
}> = closedObject({
  mode: typebox.optional(typebox.string({ description: 'Permission mode, like `755` or `u=rwx,go=rx`.' })),
  parents: flagField('Create missing parents like `mkdir -p`. Default: false.'),
  path: typebox.optional(
    typebox.string({ description: 'Directory path, relative to the project or absolute.', minLength: ONE }),
  ),
  paths: typebox.optional(pathList('Alias for one or more `path` values; do not combine with `path`.')),
  verbose: flagField('Report the created directory like `mkdir -v`.'),
});
export const mkdirTool: ToolSpec<Input> = mutationTool(
  'mkdir',
  'Create a directory with Linux `mkdir` semantics (`-p`, `-m`, `-v`). '
  + 'Targets outside the project, including through symlinks, require external_directory approval.',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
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
);
