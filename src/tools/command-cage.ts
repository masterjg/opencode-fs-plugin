import * as path from 'node:path';
import type * as Procage from 'procage';
import {
  addCommandRoots,
  addRules,
  isPolicyDocument,
  type PolicyDocument,
  proxyGapReason,
  ProxyUnsupportedError,
} from './command-policy.js';
import type {
  CagedInput,
  CagedPlan,
  CageOptions,
  Relaxation,
} from './command-types.js';
import { errorMessage, FsError } from '../core/errors.js';
import { NUMBER_60000, ZERO } from '../core/numbers.js';
import { getRuntime } from '../core/runtime.js';
import { NO_VALUE } from '../core/absent.js';
import type { Ro } from '../core/readonly.js';

let procage: Promise<typeof Procage> | undefined;
export type CageInstance = Procage.Cage;
const loadProcageApi = async (): Promise<typeof Procage> => {
  try {
    procage ??= import('procage');
    return await procage;
  } catch (error: unknown) {
    throw new FsError(`exec sandbox is unavailable: ${errorMessage(error)}`, 'unsupported');
  }
};
export const isAborted = (signal: Ro<AbortSignal>): boolean => signal.aborted;
export const buildChildEnv = ({ ctx, input }: Ro<CagedPlan>): Record<string, string> => {
  const envEntries: [string, string][] = [['TMPDIR', input.tempDir]];
  if (input.commandPaths.length > ZERO) {
    envEntries.push([
      'PATH',
      [...input.commandPaths, getRuntime().env.PATH ?? '']
        .filter((entry: string): boolean => entry.length > ZERO)
        .join(path.delimiter),
    ]);
  }
  const mergedEnvVars: [string, string][] = Object.entries({
    ...ctx.commandEnvVars,
    ...input.fileEnvVars,
    ...input.envVars,
  });
  for (const [name, value] of mergedEnvVars) {
    envEntries.push([name, value]);
  }
  return Object.fromEntries(envEntries);
};
const HARD_DENY_CLASSES: readonly string[] = [
  'fcntl-modify',
  'privilege',
  'service-handoff',
  'process-access',
  'rename-anchors',
  'terminal-injection',
  'kernel-surface',
  'namespaces',
  'socket-families',
  'secrets',
  'trust-handoff',
  'persistence',
  'container-engines',
];
const policyDocument = function policyDocument(presetJson: unknown): PolicyDocument {
  if (!isPolicyDocument(presetJson)) {
    throw new FsError('Invalid procage policy document.', 'unsupported');
  }
  return {
    ...presetJson,
    net: 'none',
    waive: HARD_DENY_CLASSES,
  };
};
const addExternalRoots = function addExternalRoots(doc: Ro<PolicyDocument>, roots: readonly string[]): void {
  for (const access of [
    'read',
    'write',
    'exec',
  ]) {
    addRules(
      doc,
      access,
      roots,
    );
  }
};
const buildPolicy = function buildPolicy(input: Ro<CagedInput>, presetJson: unknown): PolicyDocument {
  const doc: PolicyDocument = policyDocument(presetJson);
  const execRoots: string[] = [
    path.dirname(input.executable.path),
    path.dirname(input.executable.real),
    path.dirname(process.execPath),
    path.resolve(path.dirname(process.execPath), '..'),
    path.resolve(path.dirname(input.executable.real), '..'),
  ];
  addRules(
    doc,
    'exec',
    execRoots,
  );
  addCommandRoots(doc, input.commandPaths);
  const writeRoots: string[] = [
    input.tempDir,
    input.cwd,
    ...input.allowed.map((entry: Ro<{ full: string }>): string => entry.full),
  ];
  addRules(
    doc,
    'write',
    writeRoots,
  );
  addExternalRoots(doc, input.externalRoots);
  return doc;
};
const cageOptionsFor = (input: Ro<CagedInput>): CageOptions => {
  const relax: Relaxation[] = [
    'signals-same-user',
    'no-unix-sockets',
  ];
  const options: CageOptions = {
    ...{ acceptSpawnSnapshot: true, relax },
    ...{ violations: true },
    ...input.externalRoots.includes('/') ? { allow: ['proc-other-processes'] } : {},
  };
  if (typeof input.network === 'undefined') {
    return options;
  }
  return {
    ...options,
    decide: input.network,
    decideLocal: true,
    decideTimeoutMs: NUMBER_60000,
  };
};
export const createCage = async ({ ctx, input }: Ro<CagedPlan>): Promise<CageInstance> => {
  const api: typeof Procage = await loadProcageApi();
  const presetJson: unknown = api.Policy.preset('agent_workspace', { workspace: ctx.sandbox.root }).toJSON();
  const doc: PolicyDocument = buildPolicy(input, presetJson);
  try {
    const base: Procage.Policy = api.Policy.fromJSON(doc);
    const policy: Procage.Policy = typeof input.network === 'undefined' ? base : base.withProxy([]);
    return new api.Cage(policy, cageOptionsFor(input));
  } catch (error: unknown) {
    const reason: string | undefined = typeof input.network === 'undefined' ? NO_VALUE : proxyGapReason(error, api);
    if (typeof reason !== 'undefined') {
      throw new ProxyUnsupportedError(reason);
    }
    throw new FsError(`exec policy rejected: ${errorMessage(error)}`, 'unsupported');
  }
};
