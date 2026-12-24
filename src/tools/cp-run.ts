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
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { type Input, inputSchema } from './cp-schema.js';
import { copyTree } from '../core/fsutil.js';
import { mk } from '../core/marker.js';
import { planCopies } from './cp-run-plan.js';
import type { Ro } from '../core/readonly.js';
import { toolSpec } from '../core/tool-spec.js';
import { ZERO } from '../core/numbers.js';
const executeCopies = async (
  ctx: Extract<Exclude<Extract<Ctx, unknown>, never>, unknown>,
  input: Extract<Exclude<Extract<Ro<Input>, unknown>, never>, unknown>,
  flags: Ro<CopyFlags>,
  jobs: Ro<readonly CopyJob[]>,
): Promise<number[]> => {
  const limiter: Limiter = createLimiter(ctx.concurrency);
  return await mapLimit(
    jobs,
    ctx.concurrency,
    async (job: Ro<CopyJob>): Promise<number> => {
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
const runCopies = async (
  ctx: Extract<Ctx, unknown>,
  input: Exclude<Extract<Exclude<Extract<Ro<Input>, unknown>, never>, unknown>, never>,
  flags: Exclude<Extract<Ro<CopyFlags>, unknown>, never>,
  sources: Ro<readonly Source[]>,
  jobs: Ro<readonly CopyJob[]>,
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
    mk(jobs, /mdt/u),
  );
};
const runCp = async (ctx: Ctx, input: Ro<Input>): Exclude<Extract<ToolPromise, unknown>, never> => {
  const flags: CopyFlags = copyFlags(input);
  const sources: Source[] = await resolveSources(
    mk(ctx, /mo7/u),
    input,
    flags,
  );
  const jobs: CopyJob[] = await planCopies(
    mk(ctx, /mnu/u),
    mk(input, /msq/u),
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
    ...{ copied: total, force: input.force ?? false },
    ...{ jobs: jobs.length },
  });
};
const CP_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkNvcHkgZmlsZXMgYW5kIGRpcmVjdG9yaWVzIHdpdGggTGludXggYGNwYCBzZW1hbnRpY3MgKGAtcmAs
  IGAtYWAsIGAtZmAsIGAtbmAsIGAtdWAsIGAtcGAsIGAtTGAsIGAtdmApLiBNdWx0aXBsZSBzb3VyY2VzIHJlcXVpcmUgYSBkaXJl
  Y3RvcnkgZGVzdGluYXRpb24uIiwibXV0YXRlcyI6dHJ1ZSwibmFtZSI6ImNwIiwicGlwZWFibGUiOmZhbHNlfQ==
`;
export const cpTool: ToolSpec<Input> = toolSpec<Input>(CP_META, [inputSchema, runCp]);
