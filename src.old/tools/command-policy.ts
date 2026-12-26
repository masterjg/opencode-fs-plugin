import * as path from 'node:path';
import type { NetworkMode } from './command-types.js';
import { NO_VALUE } from '../core/absent.js';
import type { Ro } from '../core/readonly.js';
import { ZERO } from '../core/numbers.js';

const EXEC_NAME: RegExp = /^[A-Za-z0-9][A-Za-z0-9._+-]*$/u;
export const isSafeExecName = (value: string): boolean => EXEC_NAME.test(value);
interface PolicyRuleList extends Array<PolicyRule> {
  readonly kind?: 'policy-rules';
}
export interface PolicyDocument {
  [key: string]: unknown;
  readonly fs: PolicyRuleList;
  readonly ipc: { readonly ['unix_sockets']: string[] };
  readonly net: string;
  readonly waive?: readonly string[];
}
const isPolicyRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object'
  && value !== null;
const isPolicyRuleList = (value: unknown): value is PolicyRuleList => Array.isArray(value);
const isPolicyIpc = (value: unknown): value is { readonly ['unix_sockets']: string[] } => {
  if (!isPolicyRecord(value)) {
    return false;
  }
  return Array.isArray(value.unix_sockets);
};
export const isPolicyDocument = (value: unknown): value is PolicyDocument => isPolicyRecord(value)
  && typeof value.net === 'string'
  && isPolicyRuleList(value.fs)
  && isPolicyIpc(value.ipc);
const isCapabilityGapError = (error: unknown, api: unknown): boolean => {
  if (typeof api !== 'object' || api === null || !('CapabilityGapError' in api)) {
    return false;
  }
  const gapErrorClass: unknown = api.CapabilityGapError;
  if (typeof gapErrorClass !== 'function') {
    return false;
  }
  return error instanceof gapErrorClass;
};
export const proxyGapReason = function proxyGapReason(error: unknown, api: unknown): string | undefined {
  if (
    !isCapabilityGapError(error, api)
    || !(error instanceof Error)
    || !('gaps' in error)
    || !Array.isArray(error.gaps)
  ) {
    return NO_VALUE;
  }
  const unsupported: boolean = error.gaps.some((gap: unknown): boolean => {
    if (typeof gap !== 'object' || gap === null) {
      return false;
    }
    return 'construct' in gap && gap.construct === 'net-proxy';
  });
  if (!unsupported) {
    return NO_VALUE;
  }
  const message: string = error.message.trim();
  return message.length > ZERO ? message : "procage's egress proxy is unavailable on this host";
};
export class ProxyUnsupportedError extends Error {
  public override readonly name: string = 'ProxyUnsupportedError';
}
export const blockedHint = function blockedHint(mode: NetworkMode): string {
  const proxyHint: string = [
    'The sandbox denied a path or refused a network flow. Approve the denied path,',
    'or the refused resource in fs_command_network, and retry.',
  ].join(' ');
  const disabledHint: string = [
    'Networking is disabled in this sandbox. Approve the denied external path in',
    "the permission prompt and retry; proxied networking needs procage's egress proxy support on this host.",
  ].join(' ');
  return mode === 'proxy' ? proxyHint : disabledHint;
};
interface PolicyRule {
  access: string;
  target: { subpath: string };
}
interface AccessRule {
  access: string;
  target: string;
}
const addRule = (doc: Ro<PolicyDocument>, access: string, target: string): void => {
  const subpath: string = path.resolve(target);
  if (
    doc.fs.some((rule: Ro<PolicyRule>): boolean => rule.access === access && rule.target.subpath === subpath)
  ) {
    return;
  }
  doc.fs.push({ access, target: { subpath } });
};
export const addRules = (doc: Ro<PolicyDocument>, access: string, targets: readonly string[]): void => {
  for (const target of targets) {
    addRule(
      doc,
      access,
      target,
    );
  }
};
export const addCommandRoots = (doc: Ro<PolicyDocument>, roots: readonly string[]): void => {
  const rules: AccessRule[] = roots.flatMap((root: string): AccessRule[] => [
    { access: 'read', target: root },
    { access: 'exec', target: root },
  ]);
  for (const rule of rules) {
    addRule(
      doc,
      rule.access,
      rule.target,
    );
  }
};
