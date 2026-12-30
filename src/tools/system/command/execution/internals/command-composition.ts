import { ApproveDeniedPaths } from '@/tools/system/command/approval/approve-denied-paths.js';
import { ApproveNextRound } from '@/tools/system/command/approval/approve-next-round.js';
import { AssertNotAborted } from '@/tools/system/command/guards/assert-not-aborted.js';
import type { Sequence as AttemptSequence } from '@/tools/system/command/attempt/sequence.js';
import { ChildEnv as BuildChildEnv } from '@/tools/system/command/build/child-env.js';
import { Policy as BuildPolicy } from '@/tools/system/command/build/policy.js';
import type { Runner as CagedRunner } from '@/tools/system/command/caged/runner.js';
import { OptionsFor as CageOptionsFor } from '@/tools/system/command/cage/options-for.js';
import { CreateAbortWatch } from '@/tools/system/command/guards/create-abort-watch.js';
import { CreateCage } from '@/tools/system/command/guards/create-cage.js';
import { DecideNetwork } from '@/tools/system/command/approval/decide-network.js';
import { DiscoverExternalPaths } from '@/tools/system/command/approval/discover-external-paths.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ExistingBoundary } from '@/tools/system/command/surface/existing-boundary.js';
import { FilterViolations } from '@/tools/system/command/guards/filter-violations.js';
import { IsAborted } from '@/tools/system/command/guards/is-aborted.js';
import { LoadProcageApi } from '@/tools/system/command/surface/load-procage-api.js';
import { GapReason as ProxyGapReason } from '@/tools/system/command/proxy/gap-reason.js';
import { Attempt as RunAttempt } from '@/tools/system/command/run/attempt.js';
import { Attempts as RunAttempts } from '@/tools/system/command/run/attempts.js';
import { Caged as RunCaged } from '@/tools/system/command/run/caged.js';
import { UnapprovedPaths } from '@/tools/system/command/approval/unapproved-paths.js';

/**
 * Wires command attempt and caged runner collaborators.
 */
export class CommandComposition {
  /**
   * Creates the attempt sequence.
   *
   * @returns The resulting value.
   */
  public static attempts(): AttemptSequence {
    const aborts = new IsAborted();
    const cagedRunner: CagedRunner = CommandComposition.cagedRunner();
    const executor = new RunAttempt(
      new AssertNotAborted(aborts),
      cagedRunner,
      new DecideNetwork(),
    );
    const approver = new ApproveNextRound(
      new ApproveDeniedPaths(new ExistingBoundary()),
      executor,
      new UnapprovedPaths(new DiscoverExternalPaths()),
    );
    return new RunAttempts(executor, approver);
  }

  /**
   * Creates the caged runner.
   *
   * @returns The resulting value.
   */
  public static cagedRunner(): CagedRunner {
    const loader = new LoadProcageApi();
    const cages = new CreateCage(
      loader,
      new BuildPolicy(),
      new CageOptionsFor(),
      new ProxyGapReason(),
    );
    return new RunCaged(
      cages,
      new BuildChildEnv(),
      CommandComposition.abortWatches(),
      new FilterViolations(),
      new ErrnoErrorNormalizer(),
    );
  }

  /**
   * Creates the abort watches.
   *
   * @returns The resulting value.
   */
  private static abortWatches(): CreateAbortWatch {
    return new CreateAbortWatch(new IsAborted());
  }
}
