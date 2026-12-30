import type { Sequence as AttemptSequence } from '@/tools/system/command/attempt/sequence.js';
import type { Buf } from '@/core/readonly/buf.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import type { Preparer as CommandPreparer } from '@/tools/system/command/execution/preparer.js';
import type { Report as CommandReport } from '@/tools/system/command/execution/report.js';
import type { Result as CommandResult } from '@/tools/system/command/execution/result.js';
import type { ResultBuilder as CommandResultBuilder } from '@/tools/system/command/execution/result-builder.js';
import type { InputDataResolver } from '@/tools/system/command/surface/input-data-resolver.js';
import type { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import type { Attempt as NetworkAttempt } from '@/tools/system/command/network/attempt.js';
import type { PreparedCagedCommand } from '@/tools/system/command/execution/prepared-caged-command.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const defaultResult: CommandResult = {
  metadata: { ok: true },
  stdout: Buffer.from('result'),
};

type CaptureCallback = (
  ctx: Ro<RunContext>,
  base: Ro<Omit<CagedInput, 'network'>>,
  network: Ro<NetworkApprovals>,
) => void;

/**
 * Handles the prepared at operation.
 *
 * @param tempDir The temp dir input.
 * @returns The resulting value.
 */
const preparedAt = (tempDir: string): PreparedCagedCommand => commandFixtures.prepared({
  args: ['arg'],
  command: 'cmd',
  tempDir,
});

/**
 * Handles the proxy attempt operation.
 *
 * @returns The resulting value.
 */
const proxyAttempt = (): NetworkAttempt => ({
  mode: 'proxy',
  outcome: commandFixtures.outcome(),
});

/**
 * Handles the attempts of operation.
 *
 * @param attempt The attempt input.
 * @param onCapture The on capture input.
 * @returns The resulting value.
 */
const attemptsOf = (
  attempt: NetworkAttempt,
  onCapture?: CaptureCallback,
): AttemptSequence => ({
  /**
   * Runs the configured value.
   *
   * @param ctx The ctx input.
   * @param base The base input.
   * @param network The network input.
   * @returns The resulting value.
   */
  run: async (ctx, base, network): Promise<NetworkAttempt> => {
    await Promise.resolve();
    if (typeof onCapture !== 'undefined') {
      onCapture(
        ctx,
        base,
        network,
      );
    }
    return attempt;
  },
});

/**
 * Handles the input of operation.
 *
 * @param data The data argument.
 * @returns The resulting value.
 */
const inputOf = (data: Buf | undefined): InputDataResolver => ({
  /**
   * Resolves the configured value.
   *
   * @returns The resulting value.
   */
  resolve: async (): Promise<Buf | undefined> => {
    await Promise.resolve();
    return data;
  },
});

/**
 * Handles the preparer of operation.
 *
 * @param prepared The prepared input.
 * @returns The resulting value.
 */
const preparerOf = (prepared: PreparedCagedCommand): CommandPreparer => ({
  /**
   * Prepares the configured value.
   *
   * @returns The resulting value.
   */
  prepare: async (): Promise<PreparedCagedCommand> => {
    await Promise.resolve();
    return prepared;
  },
});

/**
 * Handles the result of operation.
 *
 * @param onReport The on report input.
 * @returns The resulting value.
 */
const resultOf = (
  onReport?: (report: Ro<CommandReport>) => void,
): CommandResultBuilder => ({
  /**
   * Builds the configured value.
   *
   * @param report The report input.
   * @returns The resulting value.
   */
  build: (report): CommandResult => {
    if (typeof onReport !== 'undefined') {
      onReport(report);
    }
    return defaultResult;
  },
});

/**
 * Shared execute command test fixtures and collaborators.
 */
export const executeFixtures = {
  attemptsOf,
  defaultResult,
  inputOf,
  preparedAt,
  preparerOf,
  proxyAttempt,
  resultOf,
};
