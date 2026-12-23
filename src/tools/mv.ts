import {
  closedObject,
  flagField,
  mutationTool,
  transferFields,
} from './cp.js';
import {
  collectSources,
  type Job,
  planJobs,
  type SourceEntry,
  verboseOutput,
} from './mv-plan.js';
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
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { runMoves } from './mv-copy.js';
import { sourcesFrom } from '../core/aliases.js';
import { ZERO } from '../core/numbers.js';

type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{
  destination: TString;
  force: TOptional<TBoolean>;
  noClobber: TOptional<TBoolean>;
  source: TOptional<TString>;
  sources: TOptional<TArray<TString>>;
  update: TOptional<TBoolean>;
  verbose: TOptional<TBoolean>;
}> = closedObject({
  ...transferFields,
  force: flagField('Overwrite existing destinations (`-f`).'),
  noClobber: flagField('Never overwrite (`-n`).'),
  update: flagField('Move only when the source is newer (`-u`).'),
  verbose: flagField('Report moved paths (`-v`).'),
});
export const mvTool: ToolSpec<Input> = mutationTool<Input>(
  'mv',
  'Move or rename files and directories with Linux `mv` semantics (`-f`, `-n`, `-u`, `-v`). '
  + 'Cross-device moves fall back to copy-then-remove.',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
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
);
