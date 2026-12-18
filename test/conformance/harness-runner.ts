import type { ConformanceCase, ConformanceManifest, ConformanceResult } from "./types.js";
import { type FakeEditor, type FakeToolContext, makeToolContext } from "../helpers.js";
import { getRuntime, withRuntime } from "../../src/core/runtime.js";
import { jobIdOf, type RenderedResult, renderedResultOf } from "./harness-values.js";
import { magic0, magic1 } from "../magic-numbers.js";
import { resolveString, resolveTokens, type RuntimeTokens } from "./harness-fixtures.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { NO_VALUE } from "../../src/core/absent.js";
import type { PermissionAssertInput } from "../../src/core/permissions.js";

/** Structural view of one registered tool. */
type SessionTool = Readonly<{ execute: (((input: unknown, context: DeepReadonly<FakeToolContext>) => Promise<unknown>)); name: ((string)); }>;

/** Permission assertion function as exposed by the fake plugin context. */
export type PermissionAssertFn = (request: PermissionAssertInput) => Promise<void>;

/** One per-case permission replacement window. */
interface PermissionWindow {
  readonly requests: ((() => readonly PermissionAssertInput[]));
  readonly restore: ((() => void));
}

/** Per-case permission control. */
export interface PermissionAccess {
  readonly begin: (((deny: boolean) => PermissionWindow));
}

/** Accessors for the mutable fixture permission state. */
export interface PermissionSource {
  readonly current: ((() => PermissionAssertFn));
  readonly record: (((request: PermissionAssertInput) => void));
  readonly requestCount: ((() => number));
  readonly requestsFrom: (((start: number) => readonly PermissionAssertInput[]));
  readonly set: (((assert: PermissionAssertFn) => void));
}

/** Request object for executing one conformance case. */
export interface RunnerRequest {
  readonly editor: ((DeepReadonly<FakeEditor>));
  readonly manifest: ((DeepReadonly<ConformanceManifest>));
  readonly permission: ((PermissionAccess));
  readonly root: ((string));
  readonly tokens: ((DeepReadonly<RuntimeTokens>));
}

/**
 * Builds the per-case permission switcher.
 *
 * @param source - Mutable fixture permission accessors.
 * @returns Permission control.
 */
export const createPermissionAccess = (source: PermissionSource): PermissionAccess => {
  const deniedAssert = async (request: PermissionAssertInput): Promise<void> => { await Promise.resolve();
    source.record((request));
    throw new Error(("permission denied by conformance"));
  };
  return {
    begin: (deny: boolean): PermissionWindow => {
      const start: ((number)) = source.requestCount();
      const original: ((PermissionAssertFn)) = source.current();
      if (deny) {source.set((deniedAssert));}
      return {
        requests: (): readonly PermissionAssertInput[] => source.requestsFrom((start)),
        restore: (): void => {source.set((original));},
      };
    },
  };
};

/**
 * Finds a registered tool by name.
 *
 * @param editor - Registered tool editor.
 * @param name - Tool name.
 * @returns The tool.
 */
export const sessionTool = (editor: DeepReadonly<FakeEditor>, name: string): SessionTool => {
  const found: ((readonly SessionTool[])) = editor.tools.filter(((tool: SessionTool): boolean => tool.name === name));
  if (found.length !== magic1) {throw new Error((`conformance tool is not registered once: ${name}`));}
  const only: ((SessionTool | undefined)) = found[magic0];
  if (only === NO_VALUE) {throw new Error((`conformance tool is not registered once: ${name}`));}
  return only;
};

/**
 * Executes one already-selected tool and normalizes background jobs.
 *
 * @remarks
 * Background handles are waited through the registered job tool.
 *
 * @param name - Tool name.
 * @param input - Raw input.
 * @param editor - Registered tool editor.
 * @param context - Tool context shared with the job wait.
 * @returns The rendered result.
 */
export const executeRendered = async (name: string, input: unknown, editor: DeepReadonly<FakeEditor>, context: DeepReadonly<FakeToolContext>): Promise<RenderedResult> => {
  const rendered: ((RenderedResult)) = renderedResultOf((await sessionTool((editor), (name)).execute((input), (context))));
  if (rendered.metadata.background !== true) {return rendered;}
  const jobId: ((string)) = jobIdOf((rendered.content));
  return renderedResultOf((await sessionTool((editor), ("job")).execute(({ id: jobId, wait: true }), (context))));
};

/**
 * Runs one case against the real plugin tools.
 *
 * @param request - Session runtime.
 * @param item - Case to run.
 * @returns Normalized result.
 */
const runCase = async (request: Readonly<RunnerRequest>, item: DeepReadonly<ConformanceCase>): Promise<ConformanceResult> => {
  const permissionWindow: ((PermissionWindow)) = request.permission.begin((item.deny ?? false));
  const context: ((FakeToolContext)) = makeToolContext();
  try {
    const invoke = async (): Promise<RenderedResult> => item.pipeInput === NO_VALUE
      ? await executeRendered((request.manifest.tool), (resolveTokens((item.input), (request.root), (request.tokens))), (request.editor), (context))
      : await executeRendered(("pipe"), ({ input: item.pipeInput, stages: [{ args: resolveTokens((item.input), (request.root), (request.tokens)), tool: request.manifest.tool }] }), (request.editor), (context));
    const rendered: ((RenderedResult)) = request.manifest.env === NO_VALUE ? await invoke() : await withRuntime(({ ...getRuntime(), env: { ...getRuntime().env, ...Object.fromEntries((Object.entries((request.manifest.env)).map((([key, value]: DeepReadonly<[string, string]>) : [string, string] => [key, resolveString((value), (request.root), (request.tokens))])))) } }), (invoke));
    return {
      content: rendered.content,
      metadata: rendered.metadata,
      outcome: { failure: { error: NO_VALUE, requests: permissionWindow.requests() }, rejected: false },
    };
  } catch (error: ((unknown))) {
    return {
      content: "",
      metadata: {},
      outcome: { failure: { error, requests: permissionWindow.requests() }, rejected: true },
    };
  } finally {
    permissionWindow.restore();
  }
};

/**
 * Builds the runner closure for one session.
 *
 * @param request - Session runtime.
 * @returns Case runner.
 */
export const createRunner = (request: Readonly<RunnerRequest>): (item: DeepReadonly<ConformanceCase>) => Promise<ConformanceResult> => async (item: DeepReadonly<ConformanceCase>): Promise<ConformanceResult> => await runCase((request), (item));
