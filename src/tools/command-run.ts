import * as path from 'node:path';
import type * as Procage from 'procage';
import type {
  ApprovedPath,
  CagedInput,
  CagedPlan,
  ExecOutcome,
  NetworkApprovals,
  NetworkAttempt,
  NetworkDecider,
  NetworkMode,
} from './command-types.js';
import type { BigIntStats, Stats } from 'node:fs';
import {
  buildChildEnv,
  type CageInstance,
  createCage,
  isAborted,
} from './command-cage.js';
import { discoverExternalPaths, filterViolations } from './command-result.js';
import { errorMessage, FsError } from '../core/errors.js';
import {
  NUMBER_124,
  NUMBER_130,
  ONE,
  TWELVE,
  ZERO,
} from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { NO_VALUE } from '../core/absent.js';
import { ProxyUnsupportedError } from './command-policy.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { RunContext } from '../core/types.js';

interface ChildOutputPlan {
  readonly child: Awaited<ReturnType<CageInstance['spawn']>>;
  readonly getAborted: () => boolean;
  readonly input: DeepReadonly<CagedInput>;
  readonly networkMode: NetworkMode;
}
const existingBoundary = async function existingBoundary(
  ctx: DeepReadonly<RunContext>,
  candidate: string,
  current: string = candidate,
): Promise<ResolvedTarget | undefined> {
  const target: ResolvedTarget | undefined = await ctx.sandbox
    .resolveExisting(current, { allowRoot: true })
    .catch((): undefined => NO_VALUE);
  if (typeof target !== 'undefined') {
    return target.full === path.parse(target.full).root ? NO_VALUE : target;
  }
  return await existingBoundary(
    ctx,
    candidate,
    path.dirname(current),
  );
};
const approveDeniedPaths = async function approveDeniedPaths(
  ctx: DeepReadonly<RunContext>,
  network: DeepReadonly<NetworkApprovals>,
  deniedPaths: DeepReadonly<string[]>,
): Promise<ApprovedPath[]> {
  const approved: ApprovedPath[] = [];
  await eachSequential(deniedPaths, async (candidate): Promise<void> => {
    const target: ResolvedTarget | undefined = await existingBoundary(ctx, candidate);
    if (typeof target === 'undefined') {
      return;
    }
    const stats: Stats | BigIntStats | undefined = await ctx.sandbox
      .stat(target.full, candidate)
      .catch((): undefined => NO_VALUE);
    if (typeof stats === 'undefined') {
      return;
    }
    const boundary: string = stats.isDirectory() ? target.full : path.dirname(target.full);
    const dirTarget: ResolvedTarget = await ctx.sandbox.resolveExisting(boundary, { allowRoot: true });
    if (network.approved.some((entry: DeepReadonly<ApprovedPath>): boolean => entry.full === dirTarget.full)) {
      return;
    }
    await ctx.permission.assertExternal([{ boundary: dirTarget.full, target: dirTarget }]);
    approved.push({ full: dirTarget.full });
  });
  return approved;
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
      violations,
    };
  } catch (error: unknown) {
    if (getAborted()) {
      return {
        aborted: true,
        exitCode: NUMBER_130,
        networkMode,
        signal: null,
        stderr: Buffer.alloc(ZERO),
        stdout: Buffer.alloc(ZERO),
        timedOut: false,
        violations: [],
      };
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

const spawnAndCollect = async (
  ctx: DeepReadonly<RunContext>,
  cage: DeepReadonly<CageInstance>,
  plan: DeepReadonly<{ env: Record<string, string>; input: CagedInput }>,
): Promise<ExecOutcome> => {
  const input: DeepReadonly<CagedInput> = plan.input;
  const env: Record<string, string> = { ...plan.env };
  const networkMode: NetworkMode = typeof input.network === 'undefined' ? 'disabled' : 'proxy';
  let child: Awaited<ReturnType<typeof cage.spawn>> | undefined;
  let aborted: boolean = isAborted(ctx.signal);

  /** OnAbort. */
  const onAbort: () => void = (): void => {
    aborted = true;
    child?.kill();
  };

  /** @returns */
  const wasAborted: () => boolean = (): boolean => aborted;
  ctx.signal.addEventListener(
    'abort',
    onAbort,
    { once: true },
  );
  try {
    // Never start a child after an abort that arrived during setup.
    if (aborted) {
      throw new FsError('exec interrupted.', 'interrupted');
    }
    child = await spawnChild(
      ctx,
      cage,
      input,
      env,
      wasAborted,
    );

    // The abort listener could not kill a child that did not exist yet.
    if (wasAborted()) {
      child.kill();
    }
    return await collectChildOutput({
      child,
      getAborted: (): boolean => aborted,
      input,
      networkMode,
    });
  } finally {
    ctx.signal.removeEventListener('abort', onAbort);
  }
};
const runCaged = async ({ ctx, input }: DeepReadonly<CagedPlan>): Promise<ExecOutcome> => {
  const cage: CageInstance = await createCage({ ctx, input });
  const env: Record<string, string> = buildChildEnv({ ctx, input });
  return await spawnAndCollect(
    ctx,
    cage,
    { env, input },
  );
};
const decideNetwork
  = (assertNetwork: (resource: string) => Promise<void>): NetworkDecider =>
    async (flow: DeepReadonly<Procage.Flow>): Promise<boolean> => {
      try {
        await assertNetwork(flow.host);
        return true;
      } catch {
        return false;
      }
    };
const runAttempt = async ({
  ctx,
  base,
  assertNetwork,
}: DeepReadonly<{
  assertNetwork: (resource: string) => Promise<void>;
  base: Omit<CagedInput, 'network'>;
  ctx: RunContext;
}>): Promise<NetworkAttempt> => {
  if (isAborted(ctx.signal)) {
    throw new FsError('exec interrupted.', 'interrupted');
  }
  try {
    return {
      mode: 'proxy',
      outcome: await runCaged({ ctx, input: { ...base, network: decideNetwork(assertNetwork) } }),
    };
  } catch (error: unknown) {
    if (!(error instanceof ProxyUnsupportedError)) {
      throw error;
    }

    // An abort while constructing the proxy policy must not fall through to an offline child.
    if (isAborted(ctx.signal)) {
      throw new FsError('exec interrupted.', 'interrupted');
    }

    /** Nothing is granted without the proxy, so this fallback cannot mask a denial; it only reports why networking is disabled. */
    return {
      mode: 'disabled',
      outcome: await runCaged({ ctx, input: base }),
      reason: error.message,
    };
  }
};
const approveNextRound = async function approveNextRound(
  ctx: DeepReadonly<RunContext>,
  base: DeepReadonly<Omit<CagedInput, 'network'>>,
  network: DeepReadonly<NetworkApprovals>,
  attempt: DeepReadonly<NetworkAttempt>,
  round: number,
): Promise<NetworkAttempt> {
  const deniedPaths: string[] = discoverExternalPaths(ctx, attempt.outcome).filter(
    (candidate: string): boolean =>
      !network.approved.some((entry: DeepReadonly<ApprovedPath>): boolean => entry.full === candidate),
  );
  const added: ApprovedPath[] = await approveDeniedPaths(
    ctx,
    network,
    deniedPaths,
  );
  network.approve(added);
  if (added.length === ZERO || round === TWELVE) {
    return attempt;
  }
  const nextAttempt: NetworkAttempt = await runAttempt({
    assertNetwork: network.assert,
    base,
    ctx,
  });
  return await approveNextRound(
    ctx,
    base,
    network,
    nextAttempt,
    round + ONE,
  );
};
export const runAttempts = async function runAttempts(
  ctx: DeepReadonly<RunContext>,
  base: DeepReadonly<Omit<CagedInput, 'network'>>,
  network: DeepReadonly<NetworkApprovals>,
): Promise<NetworkAttempt> {
  const attempt: NetworkAttempt = await runAttempt({
    assertNetwork: network.assert,
    base,
    ctx,
  });
  return await approveNextRound(
    ctx,
    base,
    network,
    attempt,
    ONE,
  );
};
