import * as os from 'node:os';
import {
  FOUR,
  ONE,
  ZERO,
} from '../src/core/numbers.js';
import {
  type PermissionAssertInput,
  PermissionGate,
  type PermissionRule,
  type PermissionRulesProvider,
} from '../src/core/permissions.js';
import type { DeepReadonly } from '../src/core/readonly.js';
import type { EnvFileSource } from '../src/core/env-file.js';
import { NO_VALUE } from '../src/core/absent.js';
import type { Runtime } from '../src/core/runtime.js';
import type { Sandbox } from '../src/core/sandbox.js';
import type { ToolResult } from '../src/core/types.js';

export interface RunSpecOptions {

  /** Executables allowed by the mocked fs_command permission, when set. */
  allowCommands?: readonly string[];

  /** Resolved env-file sources, as produced by the plugin option resolver. */
  commandEnvFiles?: readonly EnvFileSource[];

  /** Extra child environment entries, as resolved by the plugin option. */
  commandEnvVars?: Readonly<Record<string, string>>;

  /** Canonical trusted executable directories, as resolved by the plugin option. */
  commandPaths?: readonly string[];
  concurrency?: number;
  deny?: boolean;

  /** Reject only the removed fs_exec_network action; it must not affect a run. */
  denyLegacyNetwork?: boolean;

  /** Reject only fs_command_network, leaving the tool's own permissions allowed. */
  denyNetwork?: boolean;

  /** Add the running Node install prefix to the trusted command roots. Enabled by default so the same Node the pl... */
  grantNode?: boolean;

  /** Effective permission rules returned by the mocked host. */
  permissionRules?: readonly PermissionRule[];

  /** Runtime override for filesystem, environment, fetch and clock access. */
  runtime?: Runtime;
  signal?: AbortSignal;
  stdin?: AsyncIterable<Buffer>;
  tmpdir?: string;
}

export interface RunSpecResult<I> {

  /** Trusted command roots resolved for this run. */
  commandPaths: readonly string[];
  input: I;
  requests: PermissionAssertInput[];
  result: ToolResult;
}

export interface RunDefaults {
  commandEnvFiles: readonly EnvFileSource[];
  commandEnvVars: Readonly<Record<string, string>>;
  concurrency: number;
  signal: AbortSignal;
  tmpdir: string;
}

/** Fills the optional run context fields. */
export const runDefaults = (options: DeepReadonly<RunSpecOptions>): RunDefaults => {
  const concurrency: number = options.concurrency ?? FOUR;
  const tmpdir: string = options.tmpdir ?? os.tmpdir();
  const signal: AbortSignal = options.signal ?? new AbortController().signal;
  return {
    ...{ commandEnvFiles: options.commandEnvFiles ?? [], commandEnvVars: options.commandEnvVars ?? {} },
    ...{ concurrency, signal },
    ...{ tmpdir },
  };
};

export const permissionRulesReader = function permissionRulesReader(
  rules: readonly PermissionRule[] | undefined,
): PermissionRulesProvider | undefined {
  return typeof rules === 'undefined'
    ? NO_VALUE
    : async (): Promise<readonly PermissionRule[]> => await Promise.resolve(rules);
};

/** Builds a recording permission gate for one sandbox. */
export const permissionGate = function permissionGate(
  sandbox: DeepReadonly<Sandbox>,
  action: string,
  assertPermission: (request: PermissionAssertInput) => Promise<void>,
  readRules?: PermissionRulesProvider,
): PermissionGate {
  return new PermissionGate(
    { ...{ agent: 'worker', id: 'call_test' }, ...{ messageID: 'msg_test', sessionID: 'ses_test' } },
    action,
    (full: string): string => sandbox.resource(full),
    assertPermission,
    readRules,
  );
};

type DenialRule = (options: DeepReadonly<RunSpecOptions>, action: string) => boolean;

type NetworkFlag = 'denyLegacyNetwork' | 'denyNetwork';
const NETWORK_RULES: readonly (readonly [NetworkFlag, string])[] = [
  ['denyNetwork', 'fs_command_network'],
  ['denyLegacyNetwork', 'fs_exec_network'],
];

/** Reports whether a network denial option matches the action. */
const blocksNetwork = function blocksNetwork(options: DeepReadonly<RunSpecOptions>, action: string): boolean {
  return NETWORK_RULES.some(
    (rule: readonly [NetworkFlag, string]): boolean => (options[rule[ZERO]] ?? false) && action === rule[ONE],
  );
};

const DENIAL_RULES: readonly DenialRule[] = [
  (options: DeepReadonly<RunSpecOptions>): boolean => options.deny ?? false,
  blocksNetwork,
];

const denied = function denied(options: DeepReadonly<RunSpecOptions>, request: PermissionAssertInput): boolean {
  if (DENIAL_RULES.some((rule: DenialRule): boolean => rule(options, request.action))) {
    return true;
  }
  if (request.action !== 'fs_command' || options.allowCommands === NO_VALUE) {
    return false;
  }
  const allowed: readonly string[] = options.allowCommands;
  return request.resources.some((resource: string): boolean => !allowed.includes(resource));
};

/** Builds the permission denial predicate for one run. */
export const deniedFor = function deniedFor(
  options: DeepReadonly<RunSpecOptions>,
): (request: PermissionAssertInput) => boolean {
  return (request: PermissionAssertInput): boolean => denied(options, request);
};

/** Builds the assertion callback that records permission requests. */
export const recorderState = function recorderState(
  deny?: (request: PermissionAssertInput) => boolean,
): { record: (request: PermissionAssertInput) => Promise<void>; requests: PermissionAssertInput[] } {
  const requests: PermissionAssertInput[] = [];
  const record = async (request: PermissionAssertInput): Promise<void> => {
    await Promise.resolve();
    requests.push(request);
    if (deny !== NO_VALUE && deny(request)) {
      throw new Error('permission denied by test');
    }
  };
  return { record, requests };
};
