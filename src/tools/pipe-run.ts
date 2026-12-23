import {
  type AnyTool,
  type PipelineState,
  REGISTRY,
  type StageInput,
  type StageOutcome,
} from './pipe-registry.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  outputBoundary,
  resolveOutputTarget,
  throwIfAborted,
  writeOutput,
} from '../core/safe-output.js';
import type { RunContext, ToolResult } from '../core/types.js';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { OCTAL_666 } from '../core/numbers-base.js';
import { parseSchema } from '../core/schema.js';
import type { PermissionGate } from '../core/permissions.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { singleChunk } from '../core/stream.js';

/**
 * Parse the stage arguments and run the tool.
 *
 * @param ctx - Context whose permission gate is replaced.
 * @param stage - Raw stage fields from the pipe call.
 * @param tool - Registered tool implementation.
 * @param data - Piped stdin for this stage.
 * @returns The tool's result.
 */
const runTool = async (
  ctx: DeepReadonly<RunContext>,
  stage: DeepReadonly<StageInput>,
  tool: DeepReadonly<AnyTool>,
  data: DeepReadonly<Buffer | undefined>,
): Promise<ToolResult> => {
  const parsed: never = parseSchema<never>(
    tool.schema,
    stage.args ?? {},
    `${stage.tool} arguments`,
  );
  const gate: DeepReadonly<PermissionGate> = ctx.permissionFor(`fs_${tool.name}`);
  const stdin: { stdin?: AsyncIterable<Buffer> } = typeof data === 'undefined' ? {} : { stdin: singleChunk(data) };
  return await tool.run(
    { ...ctx, permission: gate },
    parsed,
    { ...stdin, piped: true },
  );
};

/**
 * Summarize one completed stage.
 *
 * @param name - Stage tool name.
 * @param data - Input bytes of this stage.
 * @param result - Stage result.
 * @returns Stage stdout and summary.
 */
const normalizedStdout = function normalizedStdout(stdout: unknown): Buffer {
  return Buffer.isBuffer(stdout) ? stdout : Buffer.alloc(ZERO);
};

const stageOutcome = function stageOutcome(
  name: string,
  data: DeepReadonly<Buffer | undefined>,
  result: DeepReadonly<ToolResult>,
): StageOutcome {
  const stdout: Buffer = normalizedStdout(result.stdout);
  return {
    stdout,
    summary: {
      bytesIn: data?.length ?? ZERO,
      bytesOut: stdout.length,
      exitCode: result.exitCode ?? ZERO,
      tool: name,
    },
  };
};

/**
 * Run one pipe stage and report its outcome.
 *
 * @param ctx - Shared run context for the stage.
 * @param stage - Requested tool name and arguments.
 * @param data - Bytes produced by the previous stage.
 * @returns The stage's stdout and summary.
 */
const runStage = async function runStage(
  ctx: DeepReadonly<RunContext>,
  stage: DeepReadonly<StageInput>,
  data: DeepReadonly<Buffer | undefined>,
): Promise<StageOutcome> {
  throwIfAborted(ctx.signal);
  const tool: DeepReadonly<AnyTool> | undefined = REGISTRY.get(stage.tool);
  if (typeof tool === 'undefined') {
    throw new FsError(`Unknown pipe stage: ${stage.tool}`, 'unsupported');
  }
  const result: ToolResult = await runTool(
    ctx,
    stage,
    tool,
    data,
  );
  return stageOutcome(
    stage.tool,
    data,
    result,
  );
};

/**
 * Runs the remaining pipeline stages recursively.
 *
 * @param ctx - Shared run context for the stages.
 * @param stages - Requested stage definitions.
 * @param index - Next stage index.
 * @param state - Data and summaries accumulated so far.
 * @returns Final pipeline state.
 */
export const runStages = async function runStages(
  ctx: DeepReadonly<RunContext>,
  stages: DeepReadonly<readonly StageInput[]>,
  index: number,
  state: DeepReadonly<PipelineState>,
): Promise<PipelineState> {
  const stage: DeepReadonly<StageInput> | undefined = stages[index];
  if (typeof stage === 'undefined') {
    return state;
  }
  const outcome: StageOutcome = await runStage(
    ctx,
    stage,
    state.data,
  );
  return await runStages(ctx, stages, index + ONE, {
    data: outcome.stdout,
    stages: [...state.stages, outcome.summary],
  });
};

/**
 * Write the pipeline result through the final tee.
 *
 * @param ctx - Context supplying the sandbox and output gate.
 * @param output - Caller-supplied tee path.
 * @param stdout - Complete pipeline output.
 * @param append - True for `>>` semantics.
 * @returns Resolves after the tee write.
 */
export const writeFinal = async (
  ctx: DeepReadonly<RunContext>,
  output: string,
  stdout: DeepReadonly<Buffer>,
  append: boolean,
): Promise<void> => {
  const target: ResolvedTarget = await resolveOutputTarget(ctx.sandbox, output);
  const gate: DeepReadonly<PermissionGate> = ctx.permissionFor('fs_tee');
  await gate.assert([{ boundary: outputBoundary(target.full), target }]);
  await writeOutput(target.full, stdout, {
    append,
    mode: OCTAL_666,
    signal: ctx.signal,
  });
};
