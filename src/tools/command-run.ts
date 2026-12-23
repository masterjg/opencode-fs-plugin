import type * as Procage from 'procage';
import type {
  ApprovedPath,
  CagedInput,
  ExecOutcome,
  NetworkApprovals,
  NetworkAttempt,
  NetworkDecider,
} from './command-types.js';
import {
  ONE,
  TWELVE,
  ZERO,
} from '../core/numbers.js';
import { approveDeniedPaths } from './command-approvals.js';
import type { DeepReadonly } from '../core/readonly.js';
import { discoverExternalPaths } from './command-result.js';
import { FsError } from '../core/errors.js';
import { isAborted } from './command-cage.js';
import { ProxyUnsupportedError } from './command-policy.js';
import { runCaged } from './command-child.js';
import type { RunContext } from '../core/types.js';

/**
 * Throws when the run signal is already aborted.
 *
 * @param signal - Run abort signal.
 * @returns Nothing.
 */
const assertNotAborted = (signal: DeepReadonly<AbortSignal>): void => {
  if (isAborted(signal)) {
    throw new FsError('exec interrupted.', 'interrupted');
  }
};

const decideNetwork = function decideNetwork(
  assertNetwork: (resource: string) => Promise<void>,
): NetworkDecider {
  return async (flow: DeepReadonly<Procage.Flow>): Promise<boolean> => {
    try {
      await assertNetwork(flow.host);
      return true;
    } catch {
      return false;
    }
  };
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
  assertNotAborted(ctx.signal);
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
    assertNotAborted(ctx.signal);

    /**
     * Nothing is granted without the proxy, so this fallback cannot mask a denial; it only reports why networking is
     * disabled.
     */
    return {
      mode: 'disabled',
      outcome: await runCaged({ ctx, input: base }),
      reason: error.message,
    };
  }
};

const unapprovedPaths = (
  ctx: DeepReadonly<RunContext>,
  { network, outcome }: DeepReadonly<{ network: NetworkApprovals; outcome: ExecOutcome }>,
): string[] => discoverExternalPaths(ctx, outcome).filter(
  (candidate: string): boolean => !network.approved.some(
    (entry: DeepReadonly<ApprovedPath>): boolean => entry.full === candidate,
  ),
);

const approveNextRound = async function approveNextRound(
  ctx: DeepReadonly<RunContext>,
  base: DeepReadonly<Omit<CagedInput, 'network'>>,
  network: DeepReadonly<NetworkApprovals>,
  attempt: DeepReadonly<NetworkAttempt>,
  round: number,
): Promise<NetworkAttempt> {
  const deniedPaths: string[] = unapprovedPaths(ctx, { network, outcome: attempt.outcome });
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

/**
 * Runs command attempts, approving newly denied paths between rounds.
 *
 * @param ctx - Run context.
 * @param base - Base caged input without network.
 * @param network - Network approvals.
 * @returns The final attempt.
 */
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
