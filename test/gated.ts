import {
  invokeToolSpec,
  prepareRun,
  runContextOf,
} from './helpers.js';
import type { PermissionAssertInput, PermissionGate } from '../src/core/permissions.js';
import type {
  RunContext,
  ToolResult,
  ToolSpec,
} from '../src/core/types.js';
import type { DeepReadonly } from '../src/core/readonly.js';
import { getRuntime } from '../src/core/runtime.js';
import type { Sandbox } from '../src/core/sandbox.js';

/** One gated tool run with its recorded permission requests. */
export interface GatedRun {
  error?: unknown;
  requests: PermissionAssertInput[];
  result?: ToolResult;
}

type DenyPredicate = (request: PermissionAssertInput) => boolean;
type GatedSpec<I> = DeepReadonly<ToolSpec<I>>;
type GatedSandbox = DeepReadonly<Sandbox>;
type GatedOptions = DeepReadonly<Readonly<{ signal?: AbortSignal }>>;

interface PreparedGate<I> {
  readonly gateFor: (action: string) => PermissionGate;
  readonly input: I;
}

interface PreparedRun<I> extends PreparedGate<I> {
  readonly requests: PermissionAssertInput[];
}

const gatedContext = function gatedContext(
  sandbox: GatedSandbox,
  gate: DeepReadonly<PermissionGate>,
  gateFor: (action: string) => PermissionGate,
  options: GatedOptions,
): RunContext {
  const signal: AbortSignal = options.signal ?? new AbortController().signal;
  return runContextOf(
    sandbox,
    gate,
    gateFor,
    {
      commandPaths: [],
      grantNode: false,
      signal,
      tmpdir: getRuntime().tmpdir(),
    },
  );
};

const invokeGated = async function invokeGated<I>(
  spec: GatedSpec<I>,
  prepared: PreparedGate<I>,
  sandbox: GatedSandbox,
  options: GatedOptions,
): Promise<ToolResult> {
  const context: RunContext = gatedContext(
    sandbox,
    prepared.gateFor(`fs_${spec.name}`),
    prepared.gateFor,
    options,
  );
  return await invokeToolSpec(
    spec,
    context,
    prepared.input,
    {},
  );
};

/**
 * Runs a spec with a recording gate.
 *
 * @param spec - Tool spec.
 * @param raw - Raw input.
 * @param sandbox - Sandbox.
 * @param deny - Deny predicate.
 * @param options - Runtime options.
 * @returns The gated run.
 */
export const runGated = async function runGated<I>(
  spec: GatedSpec<I>,
  raw: unknown,
  sandbox: GatedSandbox,
  deny?: DenyPredicate,
  options: GatedOptions = {},
): Promise<GatedRun> {
  const prepared: PreparedRun<I> = prepareRun(
    spec,
    raw,
    sandbox,
    deny,
  );
  try {
    const result: ToolResult = await invokeGated(
      spec,
      prepared,
      sandbox,
      options,
    );
    return { requests: prepared.requests, result };
  } catch (error: unknown) {
    return { error, requests: prepared.requests };
  }
};
