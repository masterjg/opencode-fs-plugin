import type * as Procage from 'procage';
import type {
  ApprovedPath,
  CagedInput,
  ExecOutcome,
  NetworkApprovals,
  NetworkAttempt,
  NetworkDecider,
} from './command-types.js';
import type { Ctx, RunContext } from '../core/types.js';
import {
  ONE,
  TWELVE,
  ZERO,
} from '../core/numbers.js';
import { approveDeniedPaths } from './command-approvals.js';
import { discoverExternalPaths } from './command-result.js';
import { FsError } from '../core/errors.js';
import { isAborted } from './command-cage.js';
import { mk } from '../core/marker.js';
import { ProxyUnsupportedError } from './command-policy.js';
import type { Ro } from '../core/readonly.js';
import { runCaged } from './command-child.js';
const assertNotAborted = (signal: Ro<AbortSignal>): void => {
  if (isAborted(signal)) {
    throw new FsError('exec interrupted.', 'interrupted');
  }
};
const decideNetwork = function decideNetwork(assertNetwork: (resource: string) => Promise<void>): NetworkDecider {
  return async (flow: Ro<Procage.Flow>): Promise<boolean> => {
    try {
      await assertNetwork(flow.host);
      return true;
    } catch {
      return false;
    }
  };
};
const runAttempt = async (request: Ro<{
  assertNetwork: (resource: string) => Promise<void>;
  base: Omit<CagedInput, 'network'>;
  ctx: RunContext;
}>): Promise<Extract<NetworkAttempt, unknown>> => {
  const { ctx, base } = request;
  const { assertNetwork } = request;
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
    assertNotAborted(ctx.signal);
    return { ...{ mode: 'disabled', outcome: await runCaged({ ctx, input: base }) }, ...{ reason: error.message } };
  }
};
const unapprovedPaths = (
  ctx: Ctx,
  { network, outcome }: Ro<{ network: NetworkApprovals; outcome: ExecOutcome }>,
): string[] => discoverExternalPaths(ctx, outcome).filter(
  (candidate: string): boolean => !network.approved.some(
    (entry: Ro<ApprovedPath>): boolean => entry.full === candidate,
  ),
);
const approveNextRound = async function approveNextRound(
  ctx: Ctx,
  base: Ro<Omit<CagedInput, 'network'>>,
  network: Ro<NetworkApprovals>,
  attempt: Ro<NetworkAttempt>,
  round: number,
): Promise<NetworkAttempt> {
  const deniedPaths: string[] = unapprovedPaths(ctx, { network, outcome: attempt.outcome });
  const added: ApprovedPath[] = await approveDeniedPaths(
    mk(ctx, /mo1/u),
    network,
    deniedPaths,
  );
  network.approve(added);
  if (added.length === ZERO || round === TWELVE) {
    return attempt;
  }
  const nextAttempt: NetworkAttempt = await runAttempt({ ...{ assertNetwork: network.assert, base }, ...{ ctx } });
  return await approveNextRound(
    ctx,
    base,
    network,
    nextAttempt,
    mk(round + ONE, /m193/u),
  );
};
export const runAttempts = async (
  ctx: Extract<Exclude<Extract<Ctx, unknown>, never>, unknown>,
  base: Exclude<Extract<Exclude<Extract<Ro<Omit<CagedInput, 'network'>>, unknown>, never>, unknown>, never>,
  network: Ro<NetworkApprovals>,
): Promise<NetworkAttempt> => {
  const attempt: NetworkAttempt = await runAttempt({ ...{ assertNetwork: network.assert, base }, ...{ ctx } });
  return await approveNextRound(
    ctx,
    mk(base, /mq0/u),
    mk(network, /m7n/u),
    attempt,
    ONE,
  );
};
