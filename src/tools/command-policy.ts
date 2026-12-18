import * as path from "node:path";
import type { DeepReadonly } from "../core/readonly.js";
import type { NetworkMode } from "./command-types.js";
import { NO_VALUE } from "../core/absent.js";
import { ZERO } from "../core/numbers.js";

export const EXEC_PROXY_ENV: readonly string[] = "HTTP_PROXY HTTPS_PROXY ALL_PROXY NO_PROXY http_proxy https_proxy all_proxy no_proxy npm_config_proxy npm_config_https_proxy npm_config_http_proxy npm_config_noproxy NPM_CONFIG_PROXY NPM_CONFIG_HTTPS_PROXY NPM_CONFIG_HTTP_PROXY NPM_CONFIG_NOPROXY".split(" ");

const EXEC_NAME: RegExp = /^[A-Za-z0-9][A-Za-z0-9._+-]*$/u;

/** Rejects executable names that contain shell syntax.
 *
 * @param value -
 * @returns */
export const isSafeExecName = function isSafeExecName(value: string): boolean {
  return EXEC_NAME.test(value);
};

export interface PolicyRuleList extends Array<PolicyRule> {
  readonly kind?: "policy-rules";
}

export interface PolicyDocument { [key: string]: unknown ;readonly fs: PolicyRuleList; readonly ipc: { readonly ["unix_sockets"]: string[] }; readonly net: string; }
/**
 * Validates the policy document returned by procage presets.
 *
 * @param value - Parsed preset value.
 * @returns True when it has the expected policy fields.
 */
const isPolicyRecord = function isPolicyRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
};

const isPolicyRuleList = function isPolicyRuleList(value: unknown): value is PolicyRuleList {
  return Array.isArray(value);
};

const isPolicyIpc = function isPolicyIpc(value: unknown): value is { readonly ["unix_sockets"]: string[] } {
  if (!isPolicyRecord(value)) {return false;}
  return Array.isArray(value.unix_sockets);
};

export const isPolicyDocument = function isPolicyDocument(value: unknown): value is PolicyDocument {
  if (!isPolicyRecord(value)) {return false;}
  return typeof value.net === "string" && isPolicyRuleList(value.fs) && isPolicyIpc(value.ipc);
};
export const RELAY_CONTROL_SOCKET = "relay_control_socket";
export const RELAY_RUN_ID = "relay_run_id";
export const isCapabilityGapError = function isCapabilityGapError(error: unknown, api: unknown): boolean {
  if (typeof api !== "object" || api === null || !("CapabilityGapError" in api)) {return false;}
  const gapErrorClass: unknown = api.CapabilityGapError;
  if (typeof gapErrorClass !== "function") {return false;}
  return error instanceof gapErrorClass;
};
/** The `net-relay` gap an unsupported backend reports, if this error is one.
 *
 * @param error -
 * @param api -
 * @returns
 */
export const relayGapReason = function relayGapReason(error: unknown, api: unknown): string | undefined {
  if (!isCapabilityGapError(error, api) || !(error instanceof Error) || !("gaps" in error) || !Array.isArray(error.gaps)) {return NO_VALUE;}
  const unsupported: boolean = error.gaps.some((gap: unknown) : boolean => typeof gap === "object" && gap !== null && "construct" in gap && "kind" in gap && gap.construct === "net-relay" && gap.kind === "unsupported");
  if (!unsupported) {return NO_VALUE;}
  const message: string = error.message.trim();
  return message.length > ZERO ? message : "the transparent relay is unavailable on this host";
};

/** A recognized unsupported relay backend; the run retries with networking off. */
export class RelayUnsupportedError extends Error {
  public override readonly name: string = "RelayUnsupportedError";
}

/** Why a blocked run failed, and what to do about it.
 *
 * @param mode -
 * @returns
 */
export const blockedHint = function blockedHint(mode: NetworkMode): string {
  return mode === "relay"
    ? "The sandbox denied a path or refused a network flow. Approve the denied path, or the refused resource in fs_command_network, and retry."
    : "Networking is disabled in this sandbox. Approve the denied external path in the permission prompt and retry; relayed networking needs Linux tier T1.";
};
export interface PolicyRule { access: string; target: { subpath: string } }

/** One filesystem access rule before its target is resolved. */
export interface AccessRule { access: string; target: string }

/** @param doc -
 * @param access -
 * @param target - */
export const addRule = function addRule(doc: DeepReadonly<PolicyDocument>, access: string, target: string): void {
  const subpath: string = path.resolve(target);
  if (doc.fs.some((rule: DeepReadonly<PolicyRule>) : boolean => rule.access === access && rule.target.subpath === subpath)) {return;}
  doc.fs.push({ access, target: { subpath } });
};

/**
 * Adds one rule per target, in order, skipping duplicates.
 *
 * @param doc -
 * @param access -
 * @param targets -
 */
export const addRules = function addRules(doc: DeepReadonly<PolicyDocument>, access: string, targets: readonly string[]): void {
  for (const target of targets) {addRule(doc, access, target);}
};

/** Grant read and exec on explicitly configured roots; empty grants nothing.
 *
 * @param doc -
 * @param roots -
 * @returns */
export const addCommandRoots = function addCommandRoots(doc: DeepReadonly<PolicyDocument>, roots: readonly string[]): void {
  const rules: AccessRule[] = roots.flatMap((root: string) : AccessRule[] => [{ access: "read", target: root }, { access: "exec", target: root }]);
  for (const rule of rules) {addRule(doc, rule.access, rule.target);}
};
