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
}>): Promise<NetworkAttempt> => {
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
interface AttemptRequest {
  readonly base: Ro<Omit<CagedInput, 'network'>>;
  readonly ctx: Ctx;
  readonly network: Ro<NetworkApprovals>;
}
const runAttemptFor = async function runAttemptFor(request: AttemptRequest): Promise<NetworkAttempt> {
  const {
    base,
    ctx,
    network,
  } = request;
  return await runAttempt({ ...{ assertNetwork: network.assert, base }, ...{ ctx } });
};
const approveNextRound = async function approveNextRound(
  ctx: Ctx,
  base: Ro<Omit<CagedInput, 'network'>>,
  network: Ro<NetworkApprovals>,
  attempt: Ro<NetworkAttempt>,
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
  const nextAttempt: NetworkAttempt = await runAttemptFor({
    base,
    ctx,
    network,
  });
  return await approveNextRound(
    ctx,
    base,
    network,
    nextAttempt,
    round + ONE,
  );
};
export const runAttempts = async (
  ctx: Ctx,
  base: Ro<Omit<CagedInput, 'network'>>,
  network: Ro<NetworkApprovals>,
): Promise<NetworkAttempt> => {
  const attempt: NetworkAttempt = await runAttemptFor({
    base,
    ctx,
    network,
  });
  return await approveNextRound(
    ctx,
    base,
    network,
    attempt,
    ONE,
  );
};
