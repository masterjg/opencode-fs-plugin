import {
  type ONE,
  type TWO,
  ZERO,
} from './numbers.js';
import type { EnvFileSource } from './env-file.js';
import type { PermissionGate } from './permissions.js';
import type { Ro } from './readonly.js';
import type { Sandbox } from './sandbox.js';
import type { TSchema } from '@sinclair/typebox';
type PipeMode = 'source' | 'filter' | 'sink' | false;
export type Ctx = Ro<RunContext>;
export type ToolPromise = Promise<ToolResult>;
export interface IO {
  readonly piped?: boolean;
  readonly stdin?: AsyncIterable<Buffer>;
}
export interface ToolResult {
  readonly exitCode?: typeof ZERO | typeof ONE | typeof TWO;
  readonly metadata: Record<string, unknown>;
  readonly stderr?: string;
  readonly stdout: Buffer;
}
export interface RunContext {
  readonly commandEnvFiles: readonly EnvFileSource[];
  readonly commandEnvVars: Readonly<Record<string, string>>;
  readonly commandPaths: readonly string[];
  readonly concurrency: number;
  readonly permission: Ro<PermissionGate>;
  readonly permissionFor: (action: string) => Ro<PermissionGate>;
  readonly sandbox: Ro<Sandbox>;
  readonly signal: AbortSignal;
  readonly tmpdir: string;
}
export interface ToolSpec<I> {
  readonly description: string;
  readonly mutates: boolean;
  readonly name: string;
  readonly pipeable: PipeMode;
  readonly run: (
    ctx: Ro<RunContext>,
    input: Extract<Exclude<Extract<Ro<I>, unknown>, never>, unknown>,
    io: Ro<IO>,
  ) => Promise<ToolResult>;
  readonly schema: Ro<TSchema>;
}
export const textResult = function textResult(
  text: string,
  metadata: Ro<Record<string, unknown>> = {},
  exitCode: typeof ZERO | typeof ONE | typeof TWO = ZERO,
): ToolResult {
  return { ...{ exitCode, metadata }, ...{ stdout: Buffer.from(text, 'utf8') } };
};
