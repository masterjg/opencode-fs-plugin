import type * as Procage from 'procage';
import { type AbortWatch, startAbortWatch } from './command-abort.js';
import {
  buildChildEnv,
  type CageInstance,
  createCage,
  isAborted,
} from './command-cage.js';
import type {
  CagedInput,
  CagedPlan,
  ExecOutcome,
  NetworkMode,
} from './command-types.js';
import { errorMessage, FsError } from '../core/errors.js';
import {
  NUMBER_124,
  NUMBER_130,
  ONE,
  ZERO,
} from '../core/numbers.js';
import type { Ctx } from '../core/types.js';
import { filterViolations } from './command-result.js';
import type { Ro } from '../core/readonly.js';
interface ChildOutputPlan {
  readonly child: Awaited<ReturnType<CageInstance['spawn']>>;
  readonly getAborted: () => boolean;
  readonly input: Ro<CagedInput>;
  readonly networkMode: NetworkMode;
}
const failedOutcome = (networkMode: NetworkMode): ExecOutcome => ({
  ...{ aborted: true, exitCode: NUMBER_130 },
  ...{ networkMode, signal: null },
  ...{ stderr: Buffer.alloc(ZERO), stdout: Buffer.alloc(ZERO) },
  ...{ timedOut: false, violations: [] },
});
const outcomeFrom = async (
  out: Ro<Procage.Exit & {
    stderr: Buffer;
    stdout: Buffer;
    timedOut: boolean;
  }>,
  child: Ro<Awaited<ReturnType<CageInstance['spawn']>>>,
  networkMode: NetworkMode,
  getAborted: () => boolean,
): Promise<ExecOutcome> => {
  const violations: Procage.Violation[] = filterViolations(await child.violations());
  let exitCode: number = out.exitCode ?? ONE;
  if (out.timedOut) {
    exitCode = NUMBER_124;
  } else if (getAborted()) {
    exitCode = NUMBER_130;
  }
  return {
    ...{ aborted: getAborted(), exitCode },
    ...{ networkMode, signal: out.signal },
    ...{ stderr: out.stderr, stdout: out.stdout },
    ...{ timedOut: out.timedOut, violations: [...violations] },
  };
};
const collectChildOutput = async function collectChildOutput(
  request: Ro<ChildOutputPlan>,
): Extract<Exclude<Extract<Promise<ExecOutcome>, unknown>, never>, unknown> {
  const { child, input } = request;
  const { getAborted, networkMode } = request;
  try {
    const out: Procage.Exit & {
      stderr: Buffer;
      stdout: Buffer;
      timedOut: boolean;
    } = await child.output({
      timeout: input.timeoutMs,
      ...typeof input.input === 'undefined' ? {} : { input: input.input },
    });
    return await outcomeFrom(
      out,
      child,
      networkMode,
      getAborted,
    );
  } catch (error: unknown) {
    if (getAborted()) {
      return failedOutcome(networkMode);
    }
    throw new FsError(`exec failed: ${errorMessage(error)}`, 'unsupported');
  } finally {
    child.close();
  }
};
const spawnChild = async function spawnChild(
  ctx: Extract<Exclude<Extract<Ctx, unknown>, never>, unknown>,
  cage: Ro<CageInstance>,
  input: Ro<CagedInput>,
  env: Ro<Record<string, string>>,
  wasAborted: () => boolean,
): Promise<Awaited<ReturnType<CageInstance['spawn']>>> {
  try {
    return await cage.spawn([input.executable.path, ...input.args], {
      ...{ cwd: input.cwd, env },
      ...{ stdin: typeof input.input !== 'undefined' },
    });
  } catch (error: unknown) {
    if (wasAborted() || isAborted(ctx.signal)) {
      throw new FsError('exec interrupted.', 'interrupted');
    }
    throw new FsError(`exec spawn failed: ${errorMessage(error)}`, 'unsupported');
  }
};
const collectTracked = async (
  child: Ro<Awaited<ReturnType<CageInstance['spawn']>>>,
  { input, watch }: Ro<{ input: CagedInput; watch: AbortWatch }>,
): Promise<ExecOutcome> => await collectChildOutput({
  ...{ child, getAborted: watch.aborted },
  ...{ input, networkMode: typeof input.network === 'undefined' ? 'disabled' : 'proxy' },
});
const spawnAndCollect = async (
  ctx: Extract<Exclude<Extract<Ctx, unknown>, never>, unknown>,
  cage: Ro<CageInstance>,
  plan: Ro<{ env: Record<string, string>; input: CagedInput }>,
): Promise<ExecOutcome> => {
  const input: Ro<CagedInput> = plan.input;
  const env: Record<string, string> = { ...plan.env };
  let child: Awaited<ReturnType<typeof cage.spawn>> | undefined;
  const watch: AbortWatch = startAbortWatch(ctx, (): void => {
    child?.kill();
  });
  try {
    if (watch.aborted()) {
      throw new FsError('exec interrupted.', 'interrupted');
    }
    child = await spawnChild(
      ctx,
      cage,
      input,
      env,
      watch.aborted,
    );
    if (watch.aborted()) {
      child.kill();
    }
    return await collectTracked(child, { input, watch });
  } finally {
    watch.stop();
  }
};
export const runCaged = async ({ ctx, input }: Ro<CagedPlan>): Promise<ExecOutcome> => {
  const cage: CageInstance = await createCage({ ctx, input });
  const env: Record<string, string> = buildChildEnv({ ctx, input });
  return await spawnAndCollect(
    ctx,
    cage,
    { env, input },
  );
};
