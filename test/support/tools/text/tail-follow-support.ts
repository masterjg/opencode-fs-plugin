import { ONE } from '@/core/support/numbers/digits/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import type { Input as TailInput } from '@/tools/text/read/tail/input.js';
import { TailTool } from '@/tools/text/read/tail-tool.js';
import { toolFixtureSupport as textToolSupport } from '@support/tools/text/tool-fixture-support.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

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
  Parameters<typeof textToolSupport.withTextFixture>[typeof ZERO]
>[typeof ZERO];

interface FollowOutcome {
  readonly active: ActiveFixture;
  readonly result: Ro<ToolResult>;
}

const lateClock = (): () => number => {
  let calls: number = ZERO;
  return (): number => {
    calls += ONE;
    return calls > TWO ? LATE_NOW : ZERO;
  };
};

const readFile = (content: string): Readonly<Record<string, unknown>> => ({
  readFile: async (): Promise<Buffer> => {
    await Promise.resolve();
    return Buffer.from(content);
  },
});

const statSize = (size: number): Readonly<Record<string, unknown>> => ({
  stat: async (): Promise<{ readonly size: number }> => {
    await Promise.resolve();
    return { size };
  },
});

const abortOnStat = (
  controller: Ro<AbortController>,
  size: number,
): Readonly<Record<string, unknown>> => ({
  stat: async (): Promise<{ readonly size: number }> => {
    await Promise.resolve();
    controller.abort();
    return { size };
  },
});

const inputFor = (options: Ro<FollowOptions>): Ro<TailInput> => ({
  ...typeof options.bytes === 'undefined' ? {} : { bytes: options.bytes },
  follow: true,
  intervalMs: INTERVAL_MS,
  ...typeof options.lines === 'undefined' ? {} : { lines: options.lines },
  ...typeof options.maxBytes === 'undefined' ? {} : { maxBytes: options.maxBytes },
  paths: [options.path],
  timeoutMs: TIMEOUT_MS,
});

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
    now: options.now ?? ((): number => ZERO),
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

/** Shared tail follow fixture helpers. */
export const tailFollowSupport = {
  abortOnStat,
  lateClock,
  readFile,
  run,
  statSize,
};
