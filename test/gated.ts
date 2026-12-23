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
type DenyPredicate = (request: PermissionAssertInput) => boolean;
type GatedSpec<I> = DeepReadonly<ToolSpec<I>>;
type GatedSandbox = DeepReadonly<Sandbox>;
type GatedOptions = DeepReadonly<Readonly<{ signal?: AbortSignal }>>;

export const runGated = async function runGated<I>(
  spec: GatedSpec<I>,
  raw: unknown,
  sandbox: GatedSandbox,
  deny?: DenyPredicate,
  options: GatedOptions = {},
): Promise<GatedRun> {
  const prepared = prepareRun(
    spec,
    raw,
    sandbox,
    deny,
  );
  try {
    const gate: PermissionGate = prepared.gateFor(`fs_${spec.name}`);
    const signal: AbortSignal = options.signal ?? new AbortController().signal;
    const context: RunContext = runContextOf(sandbox, gate, prepared.gateFor, {
      commandPaths: [],
      grantNode: false,
      signal,
      tmpdir: getRuntime().tmpdir(),
    });
    const result: ToolResult = await invokeToolSpec(
      spec,
      context,
      prepared.input,
      {},
    );
    return { requests: prepared.requests, result };
  } catch (error: unknown) {
    return { error, requests: prepared.requests };
  }
};
