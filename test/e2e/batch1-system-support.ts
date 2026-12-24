import {
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import type { AnySpec } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { functionOf } from '../values.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import type { ToolSpec } from '../../src/core/types.js';

/** Describe and test titles for each probe key. */
export const TITLES = (<const>{
  date: ['date', 'formats parsed dates'],
  identity: ['id, uname and uptime', 'prints identity fields'],
  mountpoint: ['findmnt and mountpoint', 'detects mount points and quiet failures'],
  mounts: ['findmnt and mountpoint', 'lists mounts with filters'],
  system: ['id, uname and uptime', 'prints uname and uptime fields'],
}) satisfies Record<string, readonly [string, string]>;

export type ProbeKey = keyof typeof TITLES;

/** One asserted tool invocation, tagged with its owning probe key. */
export interface Probe {

  /** Test that the invocation belongs to. */
  readonly key: ProbeKey;

  /** Runs the tool and applies its assertions. */
  readonly run: (sb: DeepReadonly<Sandbox>) => Promise<void>;
}

/** Result slice passed to one probe expectation callback. */
export type ProbeOutput = DeepReadonly<Pick<RunSpecResult<never>, 'result' | 'requests'>>;

/** One probe expectation callback or an expected error code. */
export type ProbeExpectation = ((result: ProbeOutput) => void) | string;

/** Builds one probe row from an expected success or an expected error code. */
const probe = function probe<I>(
  key: ProbeKey,
  spec: DeepReadonly<ToolSpec<I>>,
  input: unknown,
  expectation: ((result: DeepReadonly<Pick<RunSpecResult<I>, 'result' | 'requests'>>) => void) | string,
): Probe {
  return {
    key,
    run: async (sb: DeepReadonly<Sandbox>): Promise<void> => {
      const raw: unknown = typeof input === 'function' ? functionOf(input)(sb) : input;
      const pending: Promise<RunSpecResult<I>> = runSpec(
        spec,
        raw,
        sb,
      );
      if (typeof expectation !== 'string') {
        expectation(await pending);
        return;
      }
      await expect(pending).rejects.toMatchObject({ code: expectation });
    },
  };
};

/** Builds a two-argument probe helper for one key and tool. */
export const probeFor = function probeFor(
  key: ProbeKey,
  spec: AnySpec,
): (input: unknown, expectation: ProbeExpectation) => Probe {
  return function probeWith(input: unknown, expectation: ProbeExpectation): Probe {
    return probe(
      key,
      spec,
      input,
      expectation,
    );
  };
};

/** Reads the stdout text of one completed probe. */
export const probeText = function probeText(result: ProbeOutput): string {
  return result.result.stdout.toString();
};
