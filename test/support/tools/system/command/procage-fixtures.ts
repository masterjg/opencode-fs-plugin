import type { Cage as CagedCage } from '@/tools/system/command/caged/cage.js';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import { fakeCageSupport } from '@support/tools/system/command/fake-cage-support.js';
import { FakeCalls } from '@support/tools/system/command/fake-calls.js';
import type { Module as ProcageModule } from '@/tools/system/command/procage/module.js';
import type { Policy as ProcagePolicy } from '@/tools/system/command/procage/policy/policy.js';
import type { Ro } from '@/core/readonly/ro.js';

interface FakeProcageOptions {
  readonly cageError?: string;
  readonly policyError?: string;
  readonly presetJson?: unknown;
  readonly withProxyError?: string;
}

/**
 * Creates the fake policy.
 *
 * @param calls The calls input.
 * @param withProxyError The with proxy error input.
 * @returns The resulting value.
 */
const makeFakePolicy = (
  calls: Ro<FakeCalls>,
  withProxyError: string | undefined,
): ProcagePolicy => {
  const policy: ProcagePolicy = {
    /**
     * Handles the with proxy operation.
     *
     * @returns The resulting value.
     */
    withProxy: (): ProcagePolicy => {
      calls.addProxy();
      if (typeof withProxyError !== 'undefined') {
        throw new Error(withProxyError);
      }
      return policy;
    },
  };
  return policy;
};

/**
 * Creates the fake cage constructor.
 *
 * @param calls The calls input.
 * @param cageError The cage error input.
 * @returns The resulting value.
 */
const makeFakeCageConstructor = (
  calls: Ro<FakeCalls>,
  cageError: string | undefined,
): ProcageModule['cage'] => (): CagedCage => {
  calls.addCage();
  if (typeof cageError !== 'undefined') {
    throw new Error(cageError);
  }
  return fakeCageSupport.fakeCage();
};

/**
 * Creates the fake policy api.
 *
 * @param options The options input.
 * @param policy The policy input.
 * @returns The resulting value.
 */
const makeFakePolicyApi = (
  options: Ro<FakeProcageOptions>,
  policy: ProcagePolicy,
): ProcageModule['policy'] => ({
  /**
   * Handles the from json operation.
   *
   * @returns The resulting value.
   */
  fromJSON: (): ProcagePolicy => {
    if (typeof options.policyError !== 'undefined') {
      throw new Error(options.policyError);
    }
    return policy;
  },

  /**
   * Handles the preset operation.
   *
   * @returns The resulting value.
   */
  preset: (): { readonly toJSON: () => unknown } => ({
    /**
     * Handles the to json operation.
     *
     * @returns The resulting value.
     */
    toJSON: (): unknown => options.presetJson ?? commandFixtures.policyDocument(),
  }),
});

/**
 * Handles the fake procage operation.
 *
 * @param options The options input.
 * @returns The resulting value.
 */
const fakeProcage = (options: Ro<FakeProcageOptions> = {}): {
  readonly api: ProcageModule;
  readonly calls: FakeCalls;
} => {
  const calls = new FakeCalls();
  const policy: ProcagePolicy = makeFakePolicy(calls, options.withProxyError);
  const api: ProcageModule = {
    cage: makeFakeCageConstructor(calls, options.cageError),
    policy: makeFakePolicyApi(options, policy),
  };
  return { api, calls };
};

/**
 * Shared fake procage cage, run, and module fixtures.
 */

export const procageFixtures = {
  cageFactory: fakeCageSupport.cageFactory,
  fakeCage: fakeCageSupport.fakeCage,
  fakeProcage,
  fakeRun: fakeCageSupport.fakeRun,
  noop: fakeCageSupport.noop,
};
