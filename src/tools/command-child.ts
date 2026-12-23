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
import type { DeepReadonly } from '../core/readonly.js';
import { filterViolations } from './command-result.js';
import type { RunContext } from '../core/types.js';

interface ChildOutputPlan {
  readonly child: Awaited<ReturnType<CageInstance['spawn']>>;
  readonly getAborted: () => boolean;
  readonly input: DeepReadonly<CagedInput>;
  readonly networkMode: NetworkMode;
}

const failedOutcome = (networkMode: NetworkMode): ExecOutcome => ({
  aborted: true,
  exitCode: NUMBER_130,
  networkMode,
  signal: null,
  stderr: Buffer.alloc(ZERO),
  stdout: Buffer.alloc(ZERO),
  timedOut: false,
  violations: [],
});

const outcomeFrom = async (
  out: DeepReadonly<Procage.Exit & {
    stderr: Buffer;
    stdout: Buffer;
    timedOut: boolean;
  }>,
  child: DeepReadonly<Awaited<ReturnType<CageInstance['spawn']>>>,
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
    aborted: getAborted(),
    exitCode,
    networkMode,
    signal: out.signal,
    stderr: out.stderr,
    stdout: out.stdout,
    timedOut: out.timedOut,
    violations: [...violations],
  };
};

const collectChildOutput = async function collectChildOutput({
  child,
  input,
  getAborted,
  networkMode,
}: DeepReadonly<ChildOutputPlan>): Promise<ExecOutcome> {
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
  ctx: DeepReadonly<RunContext>,
  cage: DeepReadonly<CageInstance>,
  input: DeepReadonly<CagedInput>,
  env: DeepReadonly<Record<string, string>>,
  wasAborted: () => boolean,
): Promise<Awaited<ReturnType<CageInstance['spawn']>>> {
  try {
    return await cage.spawn([input.executable.path, ...input.args], {
      cwd: input.cwd,
      env,
      stdin: typeof input.input !== 'undefined',
    });
  } catch (error: unknown) {
    if (wasAborted() || isAborted(ctx.signal)) {
      throw new FsError('exec interrupted.', 'interrupted');
    }
    throw new FsError(`exec spawn failed: ${errorMessage(error)}`, 'unsupported');
  }
};

const collectTracked = async (
  child: DeepReadonly<Awaited<ReturnType<CageInstance['spawn']>>>,
  { input, watch }: DeepReadonly<{ input: CagedInput; watch: AbortWatch }>,
): Promise<ExecOutcome> => await collectChildOutput({
  child,
  getAborted: watch.aborted,
  input,
  networkMode: typeof input.network === 'undefined' ? 'disabled' : 'proxy',
});

const spawnAndCollect = async (
  ctx: DeepReadonly<RunContext>,
  cage: DeepReadonly<CageInstance>,
  plan: DeepReadonly<{ env: Record<string, string>; input: CagedInput }>,
): Promise<ExecOutcome> => {
  const input: DeepReadonly<CagedInput> = plan.input;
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

/**
 * Creates a cage, spawns the command and collects its outcome.
 *
 * @param plan - Caged run plan.
 * @returns The execution outcome.
 */
export const runCaged = async ({ ctx, input }: DeepReadonly<CagedPlan>): Promise<ExecOutcome> => {
  const cage: CageInstance = await createCage({ ctx, input });
  const env: Record<string, string> = buildChildEnv({ ctx, input });
  return await spawnAndCollect(
    ctx,
    cage,
    { env, input },
  );
};
