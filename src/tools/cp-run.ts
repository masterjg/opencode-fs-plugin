import {
  assertJobsSafe,
  copyFlags,
  permissionEntries,
  resolveSources,
  verboseReport,
} from './cp-run-sources.js';
import {
  type CopyFlags,
  type CopyJob,
  copySettings,
  type Limiter,
  type Source,
} from './cp-paths.js';
import { createLimiter, mapLimit } from '../core/parallel.js';
import {
  type Input,
  inputSchema,
  mutationTool,
} from './cp-schema.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { copyTree } from '../core/fsutil.js';
import type { DeepReadonly } from '../core/readonly.js';
import { planCopies } from './cp-run-plan.js';
import { ZERO } from '../core/numbers.js';

const executeCopies = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  flags: DeepReadonly<CopyFlags>,
  jobs: DeepReadonly<readonly CopyJob[]>,
): Promise<number[]> => {
  const limiter: Limiter = createLimiter(ctx.concurrency);
  return await mapLimit(
    jobs,
    ctx.concurrency,
    async (job: DeepReadonly<CopyJob>): Promise<number> => {
      const copied: number = await copyTree(
        job.source.full,
        job.destination.full,
        {
          dereference: flags.dereference,
          preserve: flags.preserve,
          recursive: flags.recursive,
          ...copySettings(
            ctx,
            input,
            limiter,
          ),
        },
      );
      return copied;
    },
    ctx.signal,
  );
};

/**
 * Checks safety and permissions, then executes copy jobs.
 *
 * @param ctx - Run context.
 * @param input - Parsed cp input.
 * @param flags - Effective copy flags.
 * @param sources - Resolved sources.
 * @param jobs - Planned jobs.
 * @returns Copied byte counts per job.
 */
const runCopies = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  flags: DeepReadonly<CopyFlags>,
  sources: DeepReadonly<readonly Source[]>,
  jobs: DeepReadonly<readonly CopyJob[]>,
): Promise<number[]> => {
  await assertJobsSafe(jobs);
  await ctx.permission.assert(await permissionEntries(
    ctx,
    sources,
    jobs,
    flags.dereference,
  ));
  return await executeCopies(
    ctx,
    input,
    flags,
    jobs,
  );
};

/**
 * Copies all requested sources to the requested destination.
 *
 * @param ctx - Run context.
 * @param input - Parsed cp input.
 * @returns The tool result.
 */
const runCp = async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
  const flags: CopyFlags = copyFlags(input);
  const sources: Source[] = await resolveSources(
    ctx,
    input,
    flags,
  );
  const jobs: CopyJob[] = await planCopies(
    ctx,
    input,
    sources,
  );
  const copied: number[] = await runCopies(
    ctx,
    input,
    flags,
    sources,
    jobs,
  );
  const total: number = copied.reduce((sum: number, value: number): number => sum + value, ZERO);
  return textResult(verboseReport(jobs, input), {
    copied: total,
    force: input.force ?? false,
    jobs: jobs.length,
  });
};

export const cpTool: ToolSpec<Input> = mutationTool(
  'cp',
  [
    'Copy files and directories with Linux `cp` semantics (`-r`, `-a`, `-f`, `-n`, `-u`, `-p`, `-L`, `-v`).',
    'Multiple sources require a directory destination.',
  ].join(' '),
  inputSchema,
  runCp,
);
