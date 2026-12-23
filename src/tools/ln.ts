import {
  closedObject,
  flagField,
  mutationTool,
} from './cp.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  pathList,
  reportText,
} from './rm-shared.js';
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
import { createLinks } from './ln-ops.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { isDirectory } from './ln-target.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { sourcesFrom } from '../core/aliases.js';
import { typebox } from '../core/typebox.js';
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{
  destination: TString;
  force: TOptional<TBoolean>;
  noDereference: TOptional<TBoolean>;
  relative: TOptional<TBoolean>;
  source: TOptional<TString>;
  sources: TOptional<TArray<TString>>;
  symbolic: TOptional<TBoolean>;
  verbose: TOptional<TBoolean>;
}> = closedObject({
  destination: typebox.string({
    description: 'Link path, or an existing directory for multiple sources.',
    minLength: ONE,
  }),
  force: flagField('Replace existing destinations (`-f`).'),
  noDereference: flagField('Hard-link a symlink itself (`-P`).'),
  relative: flagField('Create relative symbolic links (`-r`).'),
  source: typebox.optional(typebox.string({ description: 'Alias for a single element of `sources`.', minLength: ONE })),
  sources: typebox.optional(pathList()),
  symbolic: flagField('Create symbolic links (`-s`).'),
  verbose: flagField('Report created links (`-v`).'),
});
export const lnTool: ToolSpec<Input> = mutationTool(
  'ln',
  'Create hard or symbolic links with Linux `ln` semantics (`-s`, `-f`, `-P`, `-r`, `-v`). '
  + 'Symbolic targets may be dangling; hard-link sources must exist.',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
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
);
