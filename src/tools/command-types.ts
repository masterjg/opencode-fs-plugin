import type * as Procage from 'procage';
import type {
  IO,
  RunContext,
  ToolResult,
} from '../core/types.js';
import type { ONE, ZERO } from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';

export type CageOptions = Procage.CageOptions;
export type Relaxation = Procage.Relaxation;

/** A procage violation report flattened for stable plugin output. */
export type Violation = Readonly<{
  deniedBy: string;
  kind: string;
  message: string;
  operation: string;
  pid: number;
  process: string;
  repeats: number;
  target: string | null;
}>;
export type NetworkMode = 'proxy' | 'disabled';

/** Decides one procage network flow against the plugin's permission layer. */
export type NetworkDecider = (flow: DeepReadonly<Procage.Flow>) => Promise<boolean>;
interface OutcomeFields {
  aborted: boolean;
  exitCode: number;
  signal: string | null;
  timedOut: boolean;
}

export interface ExecOutcome extends OutcomeFields {

  /** The mode the sandbox actually ran. */
  networkMode: NetworkMode;
  stderr: Buffer;
  stdout: Buffer;
  violations: Violation[];
}

export interface CommandMetadata extends OutcomeFields {

  /** Allow metadata to satisfy the generic JSON record contract. */
  [key: string]: unknown;
  args: readonly string[];
  command: string;
  externalPaths: string[];
  network: boolean;
  networkHosts: string[];
  networkMode: NetworkMode;
  networkReason?: string;
  sandboxBlocked: boolean;
  violations: number;
}

export interface CommandBody extends Omit<CommandMetadata, 'violations'> {
  hint?: string;
  stderr: string;
  stdout: string;
  violations: readonly DeepReadonly<Violation>[];
}

interface CommandPipeResult {
  exitCode: typeof ZERO | typeof ONE;
  metadata: CommandMetadata;
  stderr: string;
  stdout: Buffer;
}

export type CommandResult = ToolResult | CommandPipeResult;

/** The per-call input of one `fs.command` invocation, already schema-checked. */
export interface CommandInput {
  args?: string[];
  command: string;
  cwd?: string;
  envVars?: Record<string, unknown>;
  stdin?: string;
  timeoutMs?: number;
}

/** One resolved executable and the path it really points at. */
export interface Executable {
  path: string;
  real: string;
}

/** One externally approved path boundary. */
export interface ApprovedPath {
  readonly full: string;
}

/** Network approvals accumulated for one run, in approval order. */
export interface NetworkApprovals {
  readonly approve: (entries: readonly DeepReadonly<ApprovedPath>[]) => void;
  readonly approved: readonly DeepReadonly<ApprovedPath>[];
  readonly assert: (resource: string) => Promise<void>;
  readonly resources: readonly string[];
}

/** Validated inputs and per-call state that the first spawn attempt needs. */
export interface PreparedCommand {
  readonly args: string[];
  readonly command: string;
  readonly commandPaths: readonly string[];
  readonly cwd: string;
  readonly envVars: Record<string, string>;
  readonly executable: Executable;
  readonly fileEnvVars: Record<string, string>;
  readonly network: NetworkApprovals;
  readonly tempDir: string;
}

export interface CagedInput {
  allowed: readonly DeepReadonly<ApprovedPath>[];
  args: string[];
  command: string;
  commandPaths: readonly string[];
  cwd: string;

  /** Validated per-call overlay, layered over the plugin defaults when the child env is built. */
  envVars: Readonly<Record<string, string>>;
  executable: Executable;

  /** Validated entries parsed from the configured env files, in merge order. */
  fileEnvVars: Readonly<Record<string, string>>;
  input: Buffer | undefined;
  network?: NetworkDecider;
  tempDir: string;
  timeoutMs: number;
}

export interface NetworkAttempt {
  readonly mode: NetworkMode;
  readonly outcome: DeepReadonly<ExecOutcome>;
  readonly reason?: string;
}
export type CommandReport = {
  readonly attempt: NetworkAttempt;
  readonly io: IO;
  readonly network: NetworkApprovals;
} & { readonly invocation: { args: string[]; command: string } };
export interface CagedPlan {
  readonly ctx: RunContext;
  readonly input: CagedInput;
}
