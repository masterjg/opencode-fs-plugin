import * as path from "node:path";
import type * as Procage from "procage";
import { addCommandRoots, addRules, EXEC_PROXY_ENV, isPolicyDocument, type PolicyDocument, RELAY_CONTROL_SOCKET, RELAY_RUN_ID, relayGapReason, RelayUnsupportedError } from "./command-policy.js";
import type { CagedInput, CagedPlan, CageOptions, Relaxation } from "./command-types.js";
import { errorMessage, FsError } from "../core/errors.js";
import { THREE, ZERO } from "../core/numbers.js";
import type { DeepReadonly } from "../core/readonly.js";
import { getRuntime } from "../core/runtime.js";
import { NO_VALUE } from "../core/absent.js";

let procage: Promise<typeof Procage> | undefined;

/** The procage cage instance type, derived from the one constructor in use. */
export type CageInstance = Procage.Cage;

/** Load procage once per process; a failure means no sandbox is available.
 *
 * @returns */
export const loadProcageApi = async function loadProcageApi(): Promise<typeof Procage> {
  try {
    procage ??= import("procage");
    return await procage;
  } catch (error: unknown) {
    throw new FsError(`exec sandbox is unavailable: ${errorMessage(error)}`, "unsupported");
  }
};
export const isAborted = function isAborted(signal: DeepReadonly<AbortSignal>): boolean {
  return signal.aborted;
};
export const buildChildEnv = function buildChildEnv({ ctx, input }: DeepReadonly<CagedPlan>): Record<string, string> {
  const envEntries: [string, string][] = [["TMPDIR", input.tempDir]];
  for (const name of EXEC_PROXY_ENV) {
    const value: string | undefined = getRuntime().env[name];
    if (typeof value !== "undefined") {envEntries.push([name, value]);}
  }
  // Prepend configured roots; leave the preset PATH untouched when empty.
  if (input.commandPaths.length > ZERO) {
    envEntries.push(["PATH", [...input.commandPaths, getRuntime().env.PATH ?? ""].filter((entry: string) : boolean => entry.length > ZERO).join(path.delimiter)]);
  }
  const mergedEnvVars: [string, string][] = Object.entries({ ...ctx.commandEnvVars, ...input.fileEnvVars, ...input.envVars });
  for (const [name, value] of mergedEnvVars) {
    envEntries.push([name, value]);
  }
  return Object.fromEntries(envEntries);
};
const buildPolicy = function buildPolicy(
  input: DeepReadonly<CagedInput>,
  presetJson: unknown,
): PolicyDocument {
  if (!isPolicyDocument(presetJson)) {throw new FsError("Invalid procage policy document.", "unsupported");}
  // Networking stays off unless procage's relay replaces this value.
  const doc: PolicyDocument = { ...presetJson, net: "none" };
  const execRoots: string[] = [
    path.dirname(input.executable.path),
    path.dirname(input.executable.real),
    path.dirname(process.execPath),
    path.resolve(path.dirname(process.execPath), ".."),
    path.resolve(path.dirname(input.executable.real), ".."),
  ];
  addRules(doc, "exec", execRoots);
  // Command roots are read+exec only; never widen the writable workspace.
  addCommandRoots(doc, input.commandPaths);
  const writeRoots: string[] = [input.tempDir, input.cwd, ...input.allowed.map((entry: DeepReadonly<{ full: string }>) : string => entry.full)];
  addRules(doc, "write", writeRoots);
  return doc;
};

const cageOptionsFor = function cageOptionsFor(input: DeepReadonly<CagedInput>): CageOptions {
  const relax: Relaxation[] = ["waive:trust-handoff", "signals-same-user", "no-unix-sockets"];
  return {
    acceptSpawnSnapshot: true,
    relax,
    violations: true,
    ...(typeof input.relay === "undefined" ? {} : {
      [RELAY_CONTROL_SOCKET]: input.relay.socketPath,
      [RELAY_RUN_ID]: input.relay.runId.toString(),
    }),
  };
};

export const createCage = async function createCage({ ctx, input }: DeepReadonly<CagedPlan>): Promise<CageInstance> {
  const api: typeof Procage = await loadProcageApi();
  const presetJson: unknown = api.Policy.preset("agent_workspace", THREE, { workspace: ctx.sandbox.root }).toJSON();
  const doc: PolicyDocument = buildPolicy(input, presetJson);
  try {
    return new api.Cage(api.Policy.fromJSON(doc), cageOptionsFor(input));
  } catch (error: unknown) {
    const reason: string | undefined = typeof input.relay === "undefined" ? NO_VALUE : relayGapReason(error, api);
    if (typeof reason !== "undefined") {throw new RelayUnsupportedError(reason);}
    throw new FsError(`exec policy rejected: ${errorMessage(error)}`, "unsupported");
  }
};
