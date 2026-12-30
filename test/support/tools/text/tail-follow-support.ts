import { RecordingCounts } from '@support/recording-counts.js';
import type { Ro } from '@/core/readonly/ro.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import type { Input as TailInput } from '@/tools/text/read/tail/input.js';
import { TailTool } from '@/tools/text/read/tail-tool.js';
import { toolFixtureSupport as textToolSupport } from '@support/tools/text/tool-fixture-support.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const EARLY_CALL_COUNT = 2;

const EARLY_NOW = 0;

const INTERVAL_MS = 50;

const TIMEOUT_MS = 100;

const LATE_NOW = 1000;

interface FollowOptions {
  readonly bytes?: number;
  readonly fsOverrides?: Readonly<Record<string, unknown>>;
  readonly lines?: number;
  readonly maxBytes?: number;
  readonly now?: () => number;
  readonly path: string;
  readonly signal?: Ro<AbortSignal>;
  readonly write?: string;
}

type ActiveFixture = ReturnType<typeof textToolSupport.contextWith>;

type TextFixture = Parameters<
  Parameters<typeof textToolSupport.withTextFixture>[RunParameterPosition]
>[FixtureParameterPosition];

type FixtureParameterPosition = 0;

type RunParameterPosition = 0;

interface FollowOutcome {
  readonly active: ActiveFixture;
  readonly result: Ro<ToolResult>;
}

/**
 * Handles the late clock operation.
 *
 * @returns The resulting value.
 */
const lateClock = (): () => number => {
  let calls: number = RecordingCounts.initial;
  return (): number => {
    calls += RecordingCounts.perEvent;
    return calls > EARLY_CALL_COUNT ? LATE_NOW : EARLY_NOW;
  };
};

/**
 * Reads the file.
 *
 * @param content The content input.
 * @returns The resulting value.
 */
const readFile = (content: string): Readonly<Record<string, unknown>> => ({
  /**
   * Reads the file.
   *
   * @returns The resulting value.
   */
  readFile: async (): Promise<Buffer> => {
    await Promise.resolve();
    return Buffer.from(content);
  },
});

/**
 * Builds a stat override backed by a fixed size.
 *
 * @param size The size input.
 * @param beforeReturn The before return callback.
 * @returns The resulting value.
 */
const statResponse = (
  size: number,
  beforeReturn?: () => void,
): Readonly<Record<string, unknown>> => ({
  /**
   * Handles the stat operation.
   *
   * @returns The resulting value.
   */
  stat: async (): Promise<{ readonly size: number }> => {
    await Promise.resolve();
    beforeReturn?.();
    return { size };
  },
});

/**
 * Handles the stat size operation.
 *
 * @param size The size input.
 * @returns The resulting value.
 */
const statSize = (size: number): Readonly<Record<string, unknown>> => statResponse(size);

/**
 * Handles the abort on stat operation.
 *
 * @param controller The controller input.
 * @param size The size input.
 * @returns The resulting value.
 */
const abortOnStat = (
  controller: Ro<AbortController>,
  size: number,
): Readonly<Record<string, unknown>> => statResponse(size, (): void => {
  controller.abort();
});

/**
 * Handles the input for operation.
 *
 * @param options The options argument.
 * @returns The resulting value.
 */
const inputFor = (options: Ro<FollowOptions>): Ro<TailInput> => ({
  ...typeof options.bytes === 'undefined' ? {} : { bytes: options.bytes },
  follow: true,
  intervalMs: INTERVAL_MS,
  ...typeof options.lines === 'undefined' ? {} : { lines: options.lines },
  ...typeof options.maxBytes === 'undefined' ? {} : { maxBytes: options.maxBytes },
  paths: [options.path],
  timeoutMs: TIMEOUT_MS,
});

/**
 * Handles the follow operation.
 *
 * @param fixture The fixture input.
 * @param options The options input.
 * @returns The resulting value.
 */
const follow = async (
  fixture: TextFixture,
  options: Ro<FollowOptions>,
): Promise<FollowOutcome> => {
  if (typeof options.write !== 'undefined') {
    await fixture.write(options.path, options.write);
  }
  const base = typeof options.fsOverrides === 'undefined'
    ? fixture.runtime
    : runtimeOverrideSupport.overrideRuntime(fixture.runtime, options.fsOverrides);
  const runtime = textToolSupport.runtimeWith(base, {
    now: options.now ?? ((): number => EARLY_NOW),
  });
  const active = textToolSupport.contextWith(fixture, {
    runtime,
    ...typeof options.signal === 'undefined' ? {} : { signal: options.signal },
  });
  const result = await textToolSupport.invoke(
    new TailTool(),
    active,
    inputFor(options),
  );
  return {
    active,
    result,
  };
};

/**
 * Runs the configured value.
 *
 * @param options The options input.
 * @returns The resulting value.
 */
const run = async (options: Ro<FollowOptions>): Promise<FollowOutcome> => {
  let outcome: FollowOutcome | undefined;
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    outcome = await follow(fixture, options);
  });
  if (typeof outcome === 'undefined') {
    throw new Error('missing follow outcome');
  }
  return outcome;
};

/**
 * Shared tail follow fixture helpers.
 */
export const tailFollowSupport = {
  abortOnStat,
  lateClock,
  readFile,
  run,
  statSize,
};
