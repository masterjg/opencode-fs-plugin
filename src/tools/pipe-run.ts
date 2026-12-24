import {
  type AnyTool,
  type PipelineState,
  REGISTRY,
  type StageInput,
  type StageOutcome,
} from './pipe-registry.js';
import type { Buf, Ro } from '../core/readonly.js';
import type {
  Ctx,
  ToolPromise,
  ToolResult,
} from '../core/types.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  outputBoundary,
  resolveOutputTarget,
  throwIfAborted,
  writeOutput,
} from '../core/safe-output.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import { OCTAL_666 } from '../core/numbers-base.js';
import { parseSchema } from '../core/schema.js';
import type { PermissionGate } from '../core/permissions.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { singleChunk } from '../core/stream.js';
const runTool = async (
  ctx: Ctx,
  stage: Extract<Ro<StageInput>, unknown>,
  tool: Exclude<Extract<Ro<AnyTool>, unknown>, never>,
  data: Extract<Ro<Buffer | undefined>, unknown>,
): ToolPromise => {
  const parsed: never = parseSchema<never>(
    tool.schema,
    stage.args ?? {},
    `${stage.tool} arguments`,
  );
  const gate: Ro<PermissionGate> = ctx.permissionFor(`fs_${tool.name}`);
  const stdin: { stdin?: AsyncIterable<Buffer> } = typeof data === 'undefined' ? {} : { stdin: singleChunk(data) };
  return await tool.run(
    { ...ctx, permission: gate },
    parsed,
    { ...stdin, piped: true },
  );
};
const normalizedStdout = function normalizedStdout(stdout: unknown): Buffer {
  return Buffer.isBuffer(stdout) ? stdout : Buffer.alloc(ZERO);
};
const stageOutcome = function stageOutcome(
  name: string,
  data: Ro<Buffer | undefined>,
  result: Ro<ToolResult>,
): StageOutcome {
  const stdout: Buffer = normalizedStdout(result.stdout);
  return {
    stdout,
    summary: {
      ...{ bytesIn: data?.length ?? ZERO, bytesOut: stdout.length },
      ...{ exitCode: result.exitCode ?? ZERO, tool: name },
    },
  };
};
type StageContext = Extract<Extract<Ctx, unknown>, unknown>;
const runStage = async (
  ctx: StageContext,
  stage: Extract<Ro<StageInput>, unknown>,
  data: Ro<Buffer | undefined>,
): Promise<StageOutcome> => {
  throwIfAborted(ctx.signal);
  const tool: Ro<AnyTool> | undefined = REGISTRY.get(stage.tool);
  if (typeof tool === 'undefined') {
    throw new FsError(`Unknown pipe stage: ${stage.tool}`, 'unsupported');
  }
  const result: ToolResult = await runTool(
    ctx,
    mk(stage, /m11q/u),
    tool,
    data,
  );
  return stageOutcome(
    stage.tool,
    data,
    mk(result, /m194/u),
  );
};
export const runStages = async (
  ctx: Ctx,
  stages: Extract<Exclude<Extract<Ro<readonly StageInput[]>, unknown>, never>, unknown>,
  index: number,
  state: Ro<PipelineState>,
): Promise<PipelineState> => {
  const stage: Ro<StageInput> | undefined = stages[index];
  if (typeof stage === 'undefined') {
    return state;
  }
  const outcome: StageOutcome = await runStage(
    ctx,
    stage,
    state.data,
  );
  return await runStages(
    ctx,
    stages,
    index + ONE,
    { data: outcome.stdout, stages: [...state.stages, outcome.summary] },
  );
};
export const writeFinal = async (ctx: Ctx, output: string, stdout: Buf, append: boolean): Promise<void> => {
  const target: ResolvedTarget = await resolveOutputTarget(ctx.sandbox, output);
  const gate: Ro<PermissionGate> = ctx.permissionFor('fs_tee');
  await gate.assert([{ boundary: outputBoundary(target.full), target }]);
  await writeOutput(
    target.full,
    stdout,
    { ...{ append, mode: OCTAL_666 }, ...{ signal: ctx.signal } },
  );
};
