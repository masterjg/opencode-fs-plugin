import type * as Procage from 'procage';
import type {
  IO,
  RunContext,
  ToolResult,
} from '../core/types.js';
import type { ONE, ZERO } from '../core/numbers.js';
import type { Ro } from '../core/readonly.js';

export type CageOptions = Procage.CageOptions;
export type Relaxation = Procage.Relaxation;
export type Violation = Readonly<{
  deniedBy: string;
  kind: Extract<string, string>;
  message: string;
  operation: Readonly<string>;
  pid: number;
  process: string;
  repeats: number;
  target: string | null;
}>;
export type NetworkMode = 'proxy' | 'disabled';
export type NetworkDecider = (flow: Ro<Procage.Flow>) => Promise<boolean>;
type OutcomeFields = { aborted: boolean; exitCode: number }
  & { signal: string | null; timedOut: boolean };
export interface ExecOutcome extends OutcomeFields {
  networkMode: NetworkMode;
  stderr: Buffer;
  stdout: Buffer;
  violations: Violation[];
}
export interface CommandMetadata extends OutcomeFields {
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
  violations: readonly Ro<Violation>[];
}
type CommandPipeResult = { exitCode: typeof ZERO | typeof ONE; metadata: CommandMetadata }
  & { stderr: string; stdout: Buffer };
export type CommandResult = ToolResult | CommandPipeResult;
export type CommandInput = { args?: string[]; command: string }
  & { cwd?: string; envVars?: Record<string, unknown> }
  & { stdin?: string; timeoutMs?: number };
export interface Executable {
  path: string;
  real: string;
}
export interface ApprovedPath {
  readonly full: string;
}
export interface NetworkApprovals {
  readonly approve: (entries: readonly Ro<ApprovedPath>[]) => void;
  readonly approved: readonly Ro<ApprovedPath>[];
  readonly assert: (resource: string) => Promise<void>;
  readonly resources: readonly string[];
}
export type PreparedCommand = { readonly args: string[]; readonly command: string }
  & { readonly commandPaths: readonly string[]; readonly cwd: string }
  & {
    readonly envVars: Record<string, string>;
    readonly executable: Executable;
    readonly externalRoots: readonly string[];
  }
  & { readonly fileEnvVars: Record<string, string>; readonly network: NetworkApprovals }
  & { readonly tempDir: string };
export interface CagedInput {
  allowed: readonly Ro<ApprovedPath>[];
  args: string[];
  command: string;
  commandPaths: readonly string[];
  cwd: string;
  envVars: Readonly<Record<string, string>>;
  executable: Executable;
  externalRoots: readonly string[];
  fileEnvVars: Readonly<Record<string, string>>;
  input: Buffer | undefined;
  network?: NetworkDecider;
  tempDir: string;
  timeoutMs: number;
}
export type NetworkAttempt = { readonly mode: NetworkMode; readonly outcome: Ro<ExecOutcome> }
  & { readonly reason?: string };
export type CommandReport = {
  readonly attempt: NetworkAttempt;
  readonly io: IO;
  readonly network: NetworkApprovals;
} & { readonly invocation: { args: string[]; command: string } };
export interface CagedPlan {
  readonly ctx: RunContext;
  readonly input: CagedInput;
}
