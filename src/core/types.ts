import {
  type ONE,
  type TWO,
  ZERO,
} from './numbers.js';
import type { DeepReadonly } from './readonly.js';
import type { EnvFileSource } from './env-file.js';
import type { PermissionGate } from './permissions.js';
import type { Sandbox } from './sandbox.js';
import type { TSchema } from '@sinclair/typebox';

type PipeMode = 'source' | 'filter' | 'sink' | false;

export interface IO {

  /** True when the tool is running inside `fs.pipe`. */
  readonly piped?: boolean;

  /** Piped input when the tool is used as a pipe stage. */
  readonly stdin?: AsyncIterable<Buffer>;
}

export interface ToolResult {
  readonly exitCode?: typeof ZERO | typeof ONE | typeof TWO;
  readonly metadata: Record<string, unknown>;
  readonly stderr?: string;
  readonly stdout: Buffer;
}

export interface RunContext {

  /**
   * Configured `commandEnvFiles` entries in merge order, each retaining its
   * original option index. `fs.command` reads them once per call, before the
   * first spawn attempt, so a rotated file applies to the next call without a
   * plugin reload and a networking-off fallback reuses the same snapshot. The
   * plugin reads them itself; the child sandbox gets no read rule for them.
   */
  readonly commandEnvFiles: readonly EnvFileSource[];

  /**
   * Validated extra environment entries configured with the plugin
   * `commandEnvVars` option. They are added to every `fs.command` child and
   * override same-named proxy or preset values; `PATH` and `TMPDIR` stay
   * plugin-managed.
   */
  readonly commandEnvVars: Readonly<Record<string, string>>;

  /**
   * Canonical trusted executable directories configured with the plugin
   * `commandPaths` option. They are prepended to PATH for `fs.command` only.
   */
  readonly commandPaths: readonly string[];
  readonly concurrency: number;
  readonly permission: DeepReadonly<PermissionGate>;
  readonly permissionFor: (action: string) => DeepReadonly<PermissionGate>;
  readonly sandbox: DeepReadonly<Sandbox>;
  readonly signal: AbortSignal;
  readonly tmpdir: string;
}

export interface ToolSpec<I> {
  readonly description: string;
  readonly mutates: boolean;
  readonly name: string;
  readonly pipeable: PipeMode;
  readonly run: (
    ctx: DeepReadonly<RunContext>,
    input: DeepReadonly<I>,
    io: DeepReadonly<IO>,
  ) => Promise<ToolResult>;
  readonly schema: TSchema;
}

/**
 * Builds a successful tool result from text.
 *
 * @param text -
 * @param metadata -
 * @param exitCode -
 * @returns
 */
export const textResult = function textResult(
  text: string,
  metadata: DeepReadonly<Record<string, unknown>> = {},
  exitCode: typeof ZERO | typeof ONE | typeof TWO = ZERO,
): ToolResult {
  return {
    exitCode,
    metadata,
    stdout: Buffer.from(text, 'utf8'),
  };
};
